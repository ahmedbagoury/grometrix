import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, MessageSquare } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { Finding, FindingStatus } from '@/domain/types'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { AuditStatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Select, Textarea } from '@/components/ui/Field'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { ScoreSummary } from '@/features/shared/ScoreSummary'
import { FindingView } from '@/features/shared/FindingView'
import { CategoryComparisonChart, ScoreTrendChart } from '@/components/ui/charts'
import { AUDIT_CATEGORIES } from '@/domain/constants'
import { useToast } from '@/components/ui/Toast'
import { Comments } from '@/features/shared/Comments'
import { formatDate } from '@/domain/format'

export function ClientAuditDetail() {
  const { auditId = '' } = useParams()
  const repo = useRepository()
  const toast = useToast()
  const [versionId, setVersionId] = useState('')
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)

  const state = useAsync(async () => {
    const audit = await repo.getAudit(auditId)
    if (!audit) throw new Error('Audit not found')
    const versions = await repo.listVersions(auditId)
    return { audit, versions }
  }, [auditId, repo])

  useEffect(() => {
    if (!versionId && state.data?.versions.length) setVersionId(state.data.versions[0].id)
  }, [state.data, versionId])

  const detail = useAsync(async () => {
    if (!versionId) return null
    const version = await repo.getVersion(versionId)
    const findings = await repo.listFindings(versionId)
    return { version, findings }
  }, [versionId, repo])

  if (state.loading) return <LoadingBlock rows={5} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  if (!state.data) return null
  const { audit, versions } = state.data
  const version = detail.data?.version ?? null
  const findings = detail.data?.findings ?? []
  const previous = version ? versions.find((entry) => entry.version === version.version - 1) ?? null : null

  const acknowledge = async (finding: Finding, status: FindingStatus) => {
    try {
      await repo.setFindingStatus(finding.id, status)
      toast.success('Finding acknowledged')
      detail.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not update the finding.')
    }
  }

  const sendRequest = async () => {
    if (!request.trim()) return
    setBusy(true)
    try {
      await repo.createComment({
        entityType: 'audit',
        entityId: audit.id,
        businessId: audit.businessId,
        body: request.trim(),
      })
      setRequest('')
      toast.success('Request sent to your consultant')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not send the request.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title={audit.title}
        description={`Published ${formatDate(audit.publishedAt)}`}
        breadcrumb={
          <Link to="/workspace/audits" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft size={12} aria-hidden /> Audit results
          </Link>
        }
        actions={<AuditStatusBadge status={audit.status} />}
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Version" htmlFor="client-version" hint="Earlier versions stay available.">
          <Select id="client-version" value={versionId} onChange={(event) => setVersionId(event.target.value)} className="w-64">
            {versions.map((entry) => (
              <option key={entry.id} value={entry.id}>
                v{entry.version} · {formatDate(entry.publishedAt ?? entry.createdAt)} · health {entry.scores.healthScore ?? '—'}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {detail.loading ? <LoadingBlock rows={3} /> : null}
      {version ? (
        <div className="grid gap-6">
          <ScoreSummary version={version} previous={previous} title="Assessment" />

          {versions.length > 1 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader title="Score trend" description="How the assessment changed between versions." />
                <CardBody>
                  <ScoreTrendChart
                    data={[...versions]
                      .sort((a, b) => a.version - b.version)
                      .map((entry) => ({
                        label: `v${entry.version}`,
                        health: entry.scores.healthScore,
                        coverage: entry.scores.coverage,
                        confidence: entry.scores.confidence,
                      }))}
                  />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="What changed" description={`v${previous?.version ?? 1} against v${version.version}`} />
                <CardBody>
                  <CategoryComparisonChart
                    data={AUDIT_CATEGORIES.filter((category) => audit.categories.includes(category.key)).map((category) => ({
                      category: category.shortLabel,
                      current: version.scores.categories.find((entry) => entry.key === category.key)?.score ?? null,
                      previous: previous?.scores.categories.find((entry) => entry.key === category.key)?.score ?? null,
                    }))}
                  />
                </CardBody>
              </Card>
            </div>
          ) : null}

          <div className="flex flex-col gap-4">
            <h2 className="text-section">Findings</h2>
            {findings.length === 0 ? (
              <Card>
                <EmptyState title="No findings on this version" description="Nothing was raised for this assessment." />
              </Card>
            ) : (
              findings.map((finding) => (
                <FindingView
                  key={finding.id}
                  finding={finding}
                  role="client"
                  onStatusChange={async (status) => acknowledge(finding, status)}
                />
              ))
            )}
          </div>

          <Card>
            <CardHeader title="Ask for a new analysis" description="Requests go to your consultant and are visible on this audit." />
            <CardBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Textarea
                  value={request}
                  onChange={(event) => setRequest(event.target.value)}
                  placeholder="What should be re-assessed, and what has changed since this audit?"
                  aria-label="Request a new analysis"
                />
                <div className="flex justify-end">
                  <Button onClick={() => void sendRequest()} loading={busy} disabled={!request.trim()} icon={<MessageSquare size={16} aria-hidden />}>
                    Send request
                  </Button>
                </div>
              </div>
              <Comments entityType="audit" entityId={audit.id} businessId={audit.businessId} />
            </CardBody>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
