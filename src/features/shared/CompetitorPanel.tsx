import { useMemo, useState } from 'react'
import { ExternalLink, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import type { Business, Competitor, CompetitorAnalysis } from '@/domain/types'
import {
  ANALYSIS_FIELDS,
  COMPETITOR_RELATIONSHIP_LABELS,
  COMPETITOR_SOCIALS,
  analysisFilled,
  competitorComparison,
  competitorCoverage,
  competitorSummary,
  normaliseAnalysis,
  normaliseSocials,
  socialHref,
  sortCompetitors,
} from '@/domain/competitors'
import { useRepository } from '@/app/session'
import { formatDate } from '@/domain/format'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal, ConfirmDialog } from '@/components/ui/Modal'
import { ProgressBar } from '@/components/ui/Score'
import { EmptyState } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import type { CompetitorWrite } from '@/data/repository'
import { createCompetitorAnalyst } from '@/ai/provider'

const emptyForm: Omit<CompetitorWrite, 'businessId'> = {
  name: '',
  website: '',
  socials: normaliseSocials(null),
  relationship: 'direct',
  notes: '',
  approximate: false,
}

/**
 * Consultant-side competitor set. Everything here is consultant-maintained and the
 * client reads it read-only: the set stays current without asking the client, and the
 * analysis fields keep the same shape the model will fill later.
 */
export function CompetitorPanel({
  business,
  competitors,
  onChanged,
}: {
  business: Business
  competitors: Competitor[]
  onChanged: () => void
}) {
  const repo = useRepository()
  const toast = useToast()
  const [estimate, setEstimate] = useState(String(business.competitorCountEstimate ?? 0))
  const [savingEstimate, setSavingEstimate] = useState(false)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [savingForm, setSavingForm] = useState(false)
  const [editing, setEditing] = useState<Competitor | null>(null)
  const [analysing, setAnalysing] = useState<Competitor | null>(null)
  const [analysisDraft, setAnalysisDraft] = useState<CompetitorAnalysis>(normaliseAnalysis(null))
  const [savingAnalysis, setSavingAnalysis] = useState(false)
  const [deleting, setDeleting] = useState<Competitor | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)
  const [analysingBusy, setAnalysingBusy] = useState(false)

  // The model route is wired but dormant until VITE_AI_FUNCTION_URL points at a
  // deployed function with its key set; the manual fields are the fallback.
  const analyst = createCompetitorAnalyst(import.meta.env.VITE_AI_FUNCTION_URL ?? '')

  const ordered = useMemo(() => sortCompetitors(competitors), [competitors])
  const coverage = competitorCoverage(Number(estimate) || 0, competitors)
  const comparison = useMemo(() => competitorComparison(business, competitors), [business, competitors])

  const saveEstimate = async () => {
    const value = Math.max(0, Math.round(Number(estimate) || 0))
    setSavingEstimate(true)
    try {
      await repo.updateBusiness(business.id, { competitorCountEstimate: value })
      toast.success('Market estimate saved')
      onChanged()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the estimate.')
    } finally {
      setSavingEstimate(false)
    }
  }

  const openAdd = () => {
    setForm(emptyForm)
    setEditing(null)
    setAdding(true)
  }

  const openEdit = (competitor: Competitor) => {
    setForm({
      name: competitor.name,
      website: competitor.website,
      socials: normaliseSocials(competitor.socials),
      relationship: competitor.relationship,
      notes: competitor.notes,
      approximate: competitor.approximate,
    })
    setEditing(competitor)
    setAdding(true)
  }

  const submitForm = async () => {
    if (!form.name.trim()) {
      toast.error('A competitor needs a name.')
      return
    }
    setSavingForm(true)
    try {
      if (editing) {
        await repo.updateCompetitor(editing.id, form)
        toast.success('Competitor updated')
      } else {
        await repo.createCompetitor({ ...form, businessId: business.id })
        toast.success('Competitor added')
      }
      setAdding(false)
      setEditing(null)
      onChanged()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the competitor.')
    } finally {
      setSavingForm(false)
    }
  }

  const openAnalysis = (competitor: Competitor) => {
    setAnalysisDraft(normaliseAnalysis(competitor.analysis))
    setAnalysing(competitor)
  }

  const saveAnalysis = async () => {
    if (!analysing) return
    setSavingAnalysis(true)
    try {
      await repo.setCompetitorAnalysis(analysing.id, { ...analysisDraft, source: 'manual', updatedAt: new Date().toISOString() })
      toast.success('Analysis saved')
      setAnalysing(null)
      onChanged()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the analysis.')
    } finally {
      setSavingAnalysis(false)
    }
  }

  const runModel = async () => {
    if (!analysing) return
    setAnalysingBusy(true)
    try {
      const documents = await repo.listDocuments(business.id)
      const result = await analyst.analyse({
        mode: 'competitors',
        business: {
          name: business.name,
          industry: business.industry,
          businessType: business.businessType,
          location: business.location,
          description: business.description,
          targetAudience: business.targetAudience,
        },
        competitors: [
          {
            id: analysing.id,
            name: analysing.name,
            website: analysing.website,
            socials: analysing.socials,
            relationship: analysing.relationship,
            notes: analysing.notes,
          },
        ],
        documents: documents
          .filter((document) => document.extractedText)
          .slice(0, 5)
          .map((document) => ({
            filename: document.filename,
            category: document.category,
            note: document.note,
            excerpt: document.extractedText.slice(0, 4000),
          })),
      })
      const proposal = result.analyses.find((entry) => entry.id === analysing.id)
      if (!proposal) {
        toast.show(result.message ?? 'The model returned no analysis for this competitor.', 'info')
        return
      }
      setAnalysisDraft({ ...proposal.analysis, source: 'ai', updatedAt: new Date().toISOString() })
      toast.success('Proposal loaded. Review it, then save.')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'The analysis call failed.')
    } finally {
      setAnalysingBusy(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setDeletingBusy(true)
    try {
      await repo.deleteCompetitor(deleting.id)
      toast.success('Competitor removed')
      setDeleting(null)
      onChanged()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not remove the competitor.')
    } finally {
      setDeletingBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title="Competitor set"
          description="Maintained here, never asked of the client. The client reads this set as it stands today."
          action={
            <Button size="sm" icon={<Plus size={14} aria-hidden />} onClick={openAdd}>
              Add competitor
            </Button>
          }
        />
        <CardBody className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
            <Field label="Approximate known competitors" htmlFor="competitor-estimate" hint="How many exist in this market, mapped or not.">
              <div className="flex gap-2">
                <Input
                  id="competitor-estimate"
                  type="number"
                  min={0}
                  value={estimate}
                  onChange={(event) => setEstimate(event.target.value)}
                />
                <Button variant="secondary" onClick={() => void saveEstimate()} loading={savingEstimate}>
                  Save
                </Button>
              </div>
            </Field>
            <div className="flex flex-col justify-end gap-2">
              <p className="text-meta text-ink">{competitorSummary(business, competitors)}</p>
              <ProgressBar value={coverage.percent} tone={coverage.percent >= 80 ? 'success' : coverage.percent >= 40 ? 'warning' : 'critical'} right={`${coverage.percent}%`} />
              <p className="text-micro text-muted">
                {coverage.analysed} of {coverage.mapped} analysed
                {coverage.unmapped === null ? '' : ` · ${coverage.unmapped} known but not mapped`}
              </p>
            </div>
          </div>

          {ordered.length === 0 ? (
            <EmptyState title="No competitors recorded" description="Add the competitors you know of, then fill in the analysis for each." />
          ) : (
            <ul className="divide-y divide-line">
              {ordered.map((competitor) => {
                const analysis = normaliseAnalysis(competitor.analysis)
                const filled = analysisFilled(analysis)
                return (
                  <li key={competitor.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-meta font-medium text-ink">{competitor.name}</p>
                        <Badge tone={competitor.relationship === 'direct' ? 'accent' : 'neutral'}>
                          {COMPETITOR_RELATIONSHIP_LABELS[competitor.relationship]}
                        </Badge>
                        {competitor.approximate ? <Badge tone="warning">Approximate</Badge> : null}
                        <Badge tone={filled === ANALYSIS_FIELDS.length ? 'success' : filled > 0 ? 'info' : 'neutral'}>
                          {filled}/{ANALYSIS_FIELDS.length} analysed
                        </Badge>
                        {analysis.source === 'ai' ? <Badge tone="info">Model</Badge> : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-micro text-muted">
                        {competitor.website ? (
                          <a href={competitor.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                            <ExternalLink size={12} aria-hidden /> Website
                          </a>
                        ) : null}
                        {COMPETITOR_SOCIALS.map((social) => {
                          const href = socialHref(social.key, competitor.socials?.[social.key] ?? '')
                          if (!href) return null
                          return (
                            <a key={social.key} href={href} target="_blank" rel="noreferrer" className="underline">
                              {social.label}
                            </a>
                          )
                        })}
                        {competitor.notes ? <span>{competitor.notes}</span> : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="secondary" onClick={() => openAnalysis(competitor)}>
                        Analysis
                      </Button>
                      <Button size="sm" variant="ghost" icon={<Pencil size={14} aria-hidden />} onClick={() => openEdit(competitor)}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 size={14} aria-hidden />}
                        aria-label={`Remove ${competitor.name}`}
                        onClick={() => setDeleting(competitor)}
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Comparison" description="One row per dimension: the client's own profile against each competitor record." />
        {ordered.length === 0 ? (
          <EmptyState title="Nothing to compare yet" description="The comparison fills in as competitors and analyses are added." />
        ) : (
          <div className="overflow-x-auto px-5 pb-5">
            <table className="w-full border-collapse text-meta">
              <thead>
                <tr className="border-b border-line text-left">
                  <th className="py-2 pr-4 font-medium text-muted">Dimension</th>
                  <th className="py-2 pr-4 font-medium text-ink">{business.name}</th>
                  {ordered.map((competitor) => (
                    <th key={competitor.id} className="py-2 pr-4 font-medium text-muted">
                      {competitor.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.rows.map((row) => (
                  <tr key={row.key} className="border-b border-line align-top">
                    <td className="py-2 pr-4 text-muted">{row.label}</td>
                    <td className="py-2 pr-4 text-ink">{row.own || <span className="text-muted">Not recorded</span>}</td>
                    {row.cells.map((cell) => (
                      <td key={cell.competitorId} className="py-2 pr-4 text-ink">
                        {cell.value || <span className="text-muted">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {comparison.gaps.length > 0 ? (
          <CardBody className="border-t border-line">
            <p className="text-meta font-medium text-ink">Gaps between the records</p>
            <ul className="mt-2 flex flex-col gap-1">
              {comparison.gaps.map((gap) => (
                <li key={gap} className="text-micro text-muted">
                  {gap}
                </li>
              ))}
            </ul>
          </CardBody>
        ) : null}
      </Card>

      <Modal
        open={adding}
        title={editing ? `Edit ${editing.name}` : 'Add competitor'}
        description="Website and social profiles are how the client recognises them. Leave anything you have not verified empty."
        onClose={() => {
          setAdding(false)
          setEditing(null)
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)} disabled={savingForm}>
              Cancel
            </Button>
            <Button onClick={() => void submitForm()} loading={savingForm}>
              {editing ? 'Save competitor' : 'Add competitor'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" htmlFor="competitor-name" required>
            <Input id="competitor-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Website" htmlFor="competitor-website">
            <Input
              id="competitor-website"
              value={form.website}
              placeholder="https://"
              onChange={(event) => setForm({ ...form, website: event.target.value })}
            />
          </Field>
          <Field label="Relationship" htmlFor="competitor-relationship">
            <Select
              id="competitor-relationship"
              value={form.relationship}
              onChange={(event) => setForm({ ...form, relationship: event.target.value as CompetitorWrite['relationship'] })}
            >
              {Object.entries(COMPETITOR_RELATIONSHIP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Confidence" htmlFor="competitor-approximate" hint="Approximate means you know of them but have not verified the details.">
            <Select
              id="competitor-approximate"
              value={form.approximate ? 'approximate' : 'verified'}
              onChange={(event) => setForm({ ...form, approximate: event.target.value === 'approximate' })}
            >
              <option value="verified">Verified</option>
              <option value="approximate">Approximate</option>
            </Select>
          </Field>
          {COMPETITOR_SOCIALS.map((social) => (
            <Field key={social.key} label={social.label} htmlFor={`competitor-${social.key}`}>
              <Input
                id={`competitor-${social.key}`}
                value={form.socials[social.key]}
                placeholder={social.placeholder}
                onChange={(event) => setForm({ ...form, socials: { ...form.socials, [social.key]: event.target.value } })}
              />
            </Field>
          ))}
          <div className="md:col-span-2">
            <Field label="Note" htmlFor="competitor-notes" hint="One line on how they compete.">
              <Textarea id="competitor-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className="min-h-16" />
            </Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!analysing}
        title={analysing ? `Analysis: ${analysing.name}` : 'Analysis'}
        description="Same shape for every competitor, filled by hand today and by the analysis model once its key is configured."
        onClose={() => setAnalysing(null)}
        size="lg"
        footer={
          <>
            <span className="mr-auto text-micro text-muted">
              {analysisFilled(analysisDraft)} of {ANALYSIS_FIELDS.length} fields filled
              {analysisDraft.updatedAt ? ` · last saved ${formatDate(analysisDraft.updatedAt)}` : ''}
            </span>
            <Button
              variant="secondary"
              icon={<Sparkles size={14} aria-hidden />}
              onClick={() => void runModel()}
              loading={analysingBusy}
              disabled={!analyst.available}
              title={analyst.available ? 'Propose an analysis from the record' : 'Needs the analysis function URL and key'}
            >
              {analyst.available ? 'Analyse with the model' : 'Model analysis needs the key'}
            </Button>
            <Button variant="secondary" onClick={() => setAnalysing(null)} disabled={savingAnalysis}>
              Cancel
            </Button>
            <Button onClick={() => void saveAnalysis()} loading={savingAnalysis}>
              Save analysis
            </Button>
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          {ANALYSIS_FIELDS.map((field) => (
            <Field key={field.key} label={field.label} htmlFor={`analysis-${field.key}`} hint={field.hint}>
              <Textarea
                id={`analysis-${field.key}`}
                value={analysisDraft[field.key]}
                onChange={(event) => setAnalysisDraft({ ...analysisDraft, [field.key]: event.target.value })}
                className="min-h-16"
              />
            </Field>
          ))}
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-card border border-line bg-canvas p-3">
          <Sparkles size={14} aria-hidden className="mt-0.5 text-muted" />
          <p className="text-micro text-muted">
            Model analysis needs the analysis key: the edge function answers 501 until it is configured, and the app falls back to
            these fields. Nothing is imported without a consultant saving it.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Remove competitor"
        message={`Remove ${deleting?.name ?? 'this competitor'} from the set?`}
        confirmLabel="Remove"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={deletingBusy}
      />
    </div>
  )
}
