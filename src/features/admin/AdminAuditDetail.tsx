import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, FilePlus2, Plus, Send, StickyNote } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { AuditCategoryKey, AuditVersion, CriterionAssessment, Finding, FindingStatus, Rating } from '@/domain/types'
import { AUDIT_CATEGORIES, AUDIT_STATUS_LABELS, RATING_HELP, RATING_LABELS } from '@/domain/constants'
import { computeScores, scoreBand } from '@/domain/scoring'
import { formatDate, formatDateTime } from '@/domain/format'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { AuditStatusBadge, FindingStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Select, Textarea } from '@/components/ui/Field'
import { Modal, ConfirmDialog } from '@/components/ui/Modal'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { ScoreTriple, ProgressBar } from '@/components/ui/Score'
import { CategoryComparisonChart, ScoreTrendChart } from '@/components/ui/charts'
import { FindingView } from '@/features/shared/FindingView'
import { FindingEditor } from '@/features/shared/FindingEditor'
import { useToast } from '@/components/ui/Toast'

type TabKey = 'assessment' | 'findings' | 'versions' | 'notes'

export function AdminAuditDetail() {
  const { auditId = '' } = useParams()
  const repo = useRepository()
  const toast = useToast()
  const [tab, setTab] = useState<TabKey>('assessment')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingFinding, setEditingFinding] = useState<Finding | null>(null)
  const [openFinding, setOpenFinding] = useState<Finding | null>(null)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [versionNote, setVersionNote] = useState('')
  const [versionOpen, setVersionOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const state = useAsync(async () => {
    const audit = await repo.getAudit(auditId)
    if (!audit) throw new Error('Audit not found')
    const [business, versions, notes] = await Promise.all([
      repo.getBusiness(audit.businessId),
      repo.listVersions(auditId),
      repo.listNotes(auditId),
    ])
    const current = versions.find((version) => version.id === audit.currentVersionId) ?? versions[0] ?? null
    const [assessments, findings] = current
      ? await Promise.all([repo.listAssessments(current.id), repo.listFindings(current.id)])
      : [[] as CriterionAssessment[], [] as Finding[]]
    return { audit, business, versions, current, assessments, findings, notes }
  }, [auditId, repo])

  const liveScores = useMemo(() => {
    if (!state.data) return null
    const { audit, business, assessments, findings } = state.data
    return computeScores({ business, categories: audit.categories, assessments, findings })
  }, [state.data])

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  if (!state.data) return null
  const { audit, business, versions, current, assessments, findings, notes } = state.data

  const setRating = async (category: AuditCategoryKey, criterionKey: string, value: string) => {
    if (!current) return
    try {
      await repo.setAssessment({
        auditId: audit.id,
        versionId: current.id,
        category,
        criterionKey,
        rating: value === '' ? null : (Number(value) as Rating),
        note: '',
      })
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the assessment.')
    }
  }

  const publish = async () => {
    setBusy(true)
    try {
      await repo.publishAudit(audit.id)
      toast.success('Audit published to the client')
      setConfirmPublish(false)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not publish the audit.')
    } finally {
      setBusy(false)
    }
  }

  const createVersion = async () => {
    setBusy(true)
    try {
      await repo.createAuditVersion({ auditId: audit.id, note: versionNote || 'Re-assessment.' })
      toast.success('New version created')
      setVersionOpen(false)
      setVersionNote('')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not create a version.')
    } finally {
      setBusy(false)
    }
  }

  const saveFinding = async (values: Parameters<typeof repo.createFinding>[2]) => {
    if (!current) return
    try {
      if (editingFinding) {
        await repo.updateFinding(editingFinding.id, values)
        toast.success('Finding updated')
      } else {
        await repo.createFinding(audit.id, current.id, values)
        toast.success('Finding added')
      }
      setEditorOpen(false)
      setEditingFinding(null)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the finding.')
    }
  }

  const deleteFinding = async () => {
    if (!editingFinding) return
    try {
      await repo.deleteFinding(editingFinding.id)
      toast.success('Finding deleted')
      setEditorOpen(false)
      setEditingFinding(null)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not delete the finding.')
    }
  }

  const addNote = async () => {
    if (!note.trim()) return
    setBusy(true)
    try {
      await repo.createNote({ auditId: audit.id, findingId: null, businessId: audit.businessId, body: note.trim() })
      setNote('')
      state.reload()
      toast.success('Note saved')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the note.')
    } finally {
      setBusy(false)
    }
  }

  const approvedCount = findings.filter((finding) => finding.status === 'approved').length
  const assessedCount = assessments.filter((assessment) => assessment.rating !== null).length

  const findingColumns: Column<Finding>[] = [
    {
      key: 'title',
      header: 'Finding',
      render: (finding) => (
        <button
          type="button"
          className="text-left"
          onClick={() => {
            setOpenFinding(finding)
          }}
        >
          <span className="block font-medium text-ink underline">{finding.title}</span>
          <span className="block text-micro text-muted">
            {AUDIT_CATEGORIES.find((category) => category.key === finding.category)?.shortLabel}
          </span>
        </button>
      ),
    },
    { key: 'priority', header: 'Priority', render: (finding) => <PriorityBadge priority={finding.priority} /> },
    { key: 'status', header: 'Status', render: (finding) => <FindingStatusBadge status={finding.status} /> },
    {
      key: 'evidence',
      header: 'Evidence',
      render: (finding) => <span className="text-micro text-muted">{finding.evidenceSource.replace('_', ' ')}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (finding) => (
        <button
          type="button"
          className="text-meta font-medium text-ink underline"
          onClick={() => {
            setEditingFinding(finding)
            setEditorOpen(true)
          }}
        >
          Edit
        </button>
      ),
    },
  ]

  const versionColumns: Column<AuditVersion>[] = [
    {
      key: 'version',
      header: 'Version',
      render: (version) => (
        <span className="font-medium text-ink">
          v{version.version}
          {version.id === audit.currentVersionId ? <span className="ml-1.5 text-micro text-muted">current</span> : null}
        </span>
      ),
    },
    { key: 'created', header: 'Created', render: (version) => <span className="text-meta text-muted">{formatDateTime(version.createdAt)}</span> },
    { key: 'health', header: 'Health', align: 'right', render: (version) => <span className="tabular">{version.scores.healthScore ?? '—'}</span> },
    { key: 'coverage', header: 'Coverage', align: 'right', render: (version) => <span className="tabular">{version.scores.coverage}%</span> },
    { key: 'confidence', header: 'Confidence', align: 'right', render: (version) => <span className="tabular">{version.scores.confidence}%</span> },
    { key: 'published', header: 'Published', render: (version) => <span className="text-meta text-muted">{formatDate(version.publishedAt)}</span> },
  ]

  const previous = versions.find((version) => version.version === (current?.version ?? 1) - 1) ?? null

  return (
    <div>
      <PageHeader
        title={audit.title}
        description={`${business?.name ?? 'Business'} · ${audit.categories.length} categories · version ${current?.version ?? 0}`}
        breadcrumb={
          <Link to="/admin/audits" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft size={12} aria-hidden /> Audits
          </Link>
        }
        actions={
          <>
            <AuditStatusBadge status={audit.status} />
            <Button
              variant="secondary"
              icon={<FilePlus2 size={16} aria-hidden />}
              onClick={() => setVersionOpen(true)}
              disabled={audit.status === 'draft' && assessedCount === 0}
            >
              New version
            </Button>
            <Button
              icon={<Send size={16} aria-hidden />}
              onClick={() => setConfirmPublish(true)}
              disabled={audit.status === 'published' && approvedCount === 0}
            >
              Publish
            </Button>
          </>
        }
      />

      {liveScores ? (
        <Card className="mb-6">
          <CardBody>
            <ScoreTriple
              healthScore={liveScores.healthScore}
              coverage={liveScores.coverage}
              confidence={liveScores.confidence}
              healthDelta={
                previous && liveScores.healthScore !== null && previous.scores.healthScore !== null
                  ? liveScores.healthScore - previous.scores.healthScore
                  : null
              }
            />
            <p className="mt-3 text-micro text-muted">
              {assessedCount} of {liveScores.totalCriteria} criteria assessed · {findings.length} findings ·{' '}
              {approvedCount} approved · {RATING_HELP}
            </p>
          </CardBody>
        </Card>
      ) : null}

      <Tabs
        items={[
          { key: 'assessment', label: 'Assessment', count: assessedCount },
          { key: 'findings', label: 'Findings', count: findings.length },
          { key: 'versions', label: 'Versions', count: versions.length },
          { key: 'notes', label: 'Internal notes', count: notes.length },
        ]}
        active={tab}
        onChange={(key) => setTab(key as TabKey)}
      />

      <TabPanel>
        {tab === 'assessment' && current ? (
          <div className="grid gap-4">
            {audit.categories.map((categoryKey) => {
              const category = AUDIT_CATEGORIES.find((entry) => entry.key === categoryKey)
              if (!category) return null
              const categoryScore = liveScores?.categories.find((entry) => entry.key === categoryKey)
              return (
                <Card key={categoryKey}>
                  <CardHeader
                    title={category.label}
                    description={category.description}
                    action={
                      <div className="w-40">
                        <ProgressBar
                          value={categoryScore?.score ?? null}
                          tone={scoreBand(categoryScore?.score ?? null).tone}
                          right={categoryScore?.score === null ? 'No score' : `${categoryScore?.score ?? 0}`}
                        />
                      </div>
                    }
                  />
                  <CardBody className="flex flex-col gap-3">
                    {category.criteria.map((criterion) => {
                      const record = assessments.find((assessment) => assessment.criterionKey === criterion.key)
                      return (
                        <div key={criterion.key} className="grid items-start gap-2 border-b border-line/60 pb-3 last:border-0 last:pb-0 md:grid-cols-[1fr_180px]">
                          <div>
                            <p className="text-meta font-medium text-ink">{criterion.label}</p>
                            <p className="text-micro text-muted">{criterion.description}</p>
                          </div>
                          <Select
                            aria-label={`${criterion.label} rating`}
                            value={record?.rating === null || record?.rating === undefined ? '' : String(record.rating)}
                            onChange={(event) => void setRating(categoryKey, criterion.key, event.target.value)}
                            className="h-9 py-1 text-meta"
                          >
                            <option value="">Not assessed</option>
                            {[0, 1, 2, 3, 4].map((value) => (
                              <option key={value} value={value}>
                                {value} · {RATING_LABELS[value as 0 | 1 | 2 | 3 | 4]}
                              </option>
                            ))}
                          </Select>
                        </div>
                      )
                    })}
                  </CardBody>
                </Card>
              )
            })}
          </div>
        ) : null}

        {tab === 'findings' ? (
          <Card>
            <CardHeader
              title="Findings"
              description="AI or manual findings stay separate from approved ones until you move them along."
              action={
                <Button size="sm" icon={<Plus size={15} aria-hidden />} onClick={() => { setEditingFinding(null); setEditorOpen(true) }}>
                  Add finding
                </Button>
              }
            />
            <DataTable
              columns={findingColumns}
              rows={findings}
              rowKey={(finding) => finding.id}
              empty={<EmptyState title="No findings yet" description="Add the first finding from the evidence you gathered." />}
            />
          </Card>
        ) : null}

        {tab === 'versions' ? (
          <div className="grid gap-4">
            <Card>
              <CardHeader title="Version history" description="Publishing creates a new version; earlier versions stay available to the client." />
              <DataTable columns={versionColumns} rows={versions} rowKey={(version) => version.id} empty="No versions yet." />
            </Card>
            {versions.length > 1 ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Score trend" description="Health, coverage and confidence across versions." />
                  <CardBody>
                    <ScoreTrendChart
                      data={[...versions]
                        .sort((a, b) => a.version - b.version)
                        .map((version) => ({
                          label: `v${version.version}`,
                          health: version.scores.healthScore,
                          coverage: version.scores.coverage,
                          confidence: version.scores.confidence,
                        }))}
                    />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Category comparison" description={`v${previous?.version ?? 1} against v${current?.version ?? 1}.`} />
                  <CardBody>
                    <CategoryComparisonChart
                      data={AUDIT_CATEGORIES.filter((category) => audit.categories.includes(category.key)).map((category) => ({
                        category: category.shortLabel,
                        current: current?.scores.categories.find((entry) => entry.key === category.key)?.score ?? null,
                        previous: previous?.scores.categories.find((entry) => entry.key === category.key)?.score ?? null,
                      }))}
                    />
                  </CardBody>
                </Card>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'notes' ? (
          <Card>
            <CardHeader title="Internal notes" description="Consultant-only. Never visible to the client, enforced in the database." />
            <CardBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a private note" aria-label="Add a private note" />
                <div className="flex justify-end">
                  <Button size="sm" onClick={() => void addNote()} loading={busy} disabled={!note.trim()} icon={<StickyNote size={15} aria-hidden />}>
                    Save note
                  </Button>
                </div>
              </div>
              {notes.length === 0 ? (
                <EmptyState title="No notes yet" description="Notes are for your own record and for other consultants." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {notes.map((entry) => (
                    <li key={entry.id} className="rounded-card border border-line bg-canvas/60 px-3 py-2.5">
                      <p className="whitespace-pre-line text-meta text-ink">{entry.body}</p>
                      <p className="mt-1 text-micro text-muted">{formatDateTime(entry.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        ) : null}
      </TabPanel>

      <FindingEditor
        open={editorOpen}
        initial={editingFinding}
        allowedCategories={audit.categories}
        onClose={() => {
          setEditorOpen(false)
          setEditingFinding(null)
        }}
        onSave={saveFinding}
        onDelete={editingFinding ? deleteFinding : undefined}
        businessId={audit.businessId}
      />

      <Modal
        open={!!openFinding}
        title={openFinding?.title ?? 'Finding'}
        onClose={() => setOpenFinding(null)}
        size="lg"
      >
        {openFinding ? (
          <FindingView
            finding={findings.find((finding) => finding.id === openFinding.id) ?? openFinding}
            role="admin"
            onStatusChange={async (status: FindingStatus) => {
              await repo.setFindingStatus(openFinding.id, status)
              toast.success('Status updated')
              state.reload()
            }}
            onEdit={() => {
              setEditingFinding(openFinding)
              setOpenFinding(null)
              setEditorOpen(true)
            }}
          />
        ) : null}
      </Modal>

      <Modal
        open={versionOpen}
        title="Create a new version"
        description="The current assessments and findings are copied into the new version so you can update them."
        onClose={() => setVersionOpen(false)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setVersionOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void createVersion()} loading={busy}>
              Create version
            </Button>
          </>
        }
      >
        <Field label="Version note" htmlFor="version-note">
          <Textarea id="version-note" value={versionNote} onChange={(event) => setVersionNote(event.target.value)} placeholder="Re-assessment after the website rewrite." />
        </Field>
      </Modal>

      <ConfirmDialog
        open={confirmPublish}
        title="Publish this audit"
        message={`The client will see version ${current?.version ?? 1} with ${approvedCount} approved finding(s). The previous version stays in their history.`}
        confirmLabel="Publish audit"
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => void publish()}
        loading={busy}
      />

      <div className="mt-6 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface px-4 py-3 text-micro text-muted">
        <CheckCircle2 size={14} aria-hidden />
        Status flow: {Object.values(AUDIT_STATUS_LABELS).join(' → ')}. Publishing requires at least one assessment and one approved finding.
      </div>
    </div>
  )
}
