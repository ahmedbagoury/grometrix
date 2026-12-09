import { useMemo } from 'react'
import { ExternalLink } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import {
  ANALYSIS_FIELDS,
  COMPETITOR_RELATIONSHIP_LABELS,
  COMPETITOR_SOCIALS,
  competitorComparison,
  competitorCoverage,
  competitorSummary,
  normaliseAnalysis,
  socialHref,
  sortCompetitors,
} from '@/domain/competitors'
import { formatDate } from '@/domain/format'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { ProgressBar } from '@/components/ui/Score'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'

/**
 * What the client sees of the competitor set: the current, consultant-maintained
 * records, read-only. Nothing here is editable, and the page says who keeps it.
 */
export function ClientCompetitors() {
  const repo = useRepository()
  const state = useAsync(async () => {
    const businesses = await repo.listBusinesses()
    const business = businesses[0] ?? null
    const competitors = business ? await repo.listCompetitors(business.id) : []
    return { business, competitors }
  }, [repo])

  const ordered = useMemo(() => sortCompetitors(state.data?.competitors ?? []), [state.data?.competitors])
  const comparison = useMemo(
    () => competitorComparison(state.data?.business ?? null, state.data?.competitors ?? []),
    [state.data?.business, state.data?.competitors],
  )

  if (state.loading) return <LoadingBlock rows={4} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { business, competitors } = state.data ?? { business: null, competitors: [] }

  if (!business) {
    return (
      <div>
        <PageHeader title="Competitors" />
        <Card>
          <EmptyState title="No business yet" description="Your consultant will set up your business profile first." />
        </Card>
      </div>
    )
  }

  const coverage = competitorCoverage(business.competitorCountEstimate, competitors)
  const lastUpdated = competitors
    .map((competitor) => competitor.updatedAt)
    .filter(Boolean)
    .sort()
    .pop()

  return (
    <div>
      <PageHeader
        title="Competitors"
        description="Who you are up against in this market, kept current by your consultant. Read-only."
      />

      <Card className="mb-6">
        <CardBody className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-card">{competitorSummary(business, competitors)}</p>
              <p className="text-meta text-muted">
                {coverage.analysed} of {coverage.mapped} analysed
                {lastUpdated ? ` · last updated ${formatDate(lastUpdated)}` : ''}
              </p>
            </div>
            <span className="text-kpi tabular">{coverage.percent}%</span>
          </div>
          <ProgressBar value={coverage.percent} tone={coverage.percent >= 80 ? 'success' : coverage.percent >= 40 ? 'warning' : 'critical'} />
          <p className="text-micro text-muted">
            The percentage is how much of the estimated market is mapped. It says nothing about how well you compete; the audit does
            that.
          </p>
        </CardBody>
      </Card>

      {ordered.length === 0 ? (
        <Card>
          <EmptyState title="No competitors recorded yet" description="Your consultant maintains this set and will fill it in." />
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {ordered.map((competitor) => {
            const analysis = normaliseAnalysis(competitor.analysis)
            const filled = ANALYSIS_FIELDS.filter((field) => (analysis[field.key] ?? '').trim().length > 0)
            return (
              <Card key={competitor.id}>
                <CardHeader
                  title={
                    <span className="flex flex-wrap items-center gap-2">
                      {competitor.name}
                      <Badge tone={competitor.relationship === 'direct' ? 'accent' : 'neutral'}>
                        {COMPETITOR_RELATIONSHIP_LABELS[competitor.relationship]}
                      </Badge>
                      {competitor.approximate ? <Badge tone="warning">Approximate</Badge> : null}
                    </span>
                  }
                  description={competitor.notes || undefined}
                  action={
                    competitor.website ? (
                      <a
                        href={competitor.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-meta text-ink underline"
                      >
                        <ExternalLink size={13} aria-hidden /> Website
                      </a>
                    ) : null
                  }
                />
                <CardBody className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-3 text-micro text-muted">
                    {COMPETITOR_SOCIALS.map((social) => {
                      const href = socialHref(social.key, competitor.socials?.[social.key] ?? '')
                      if (!href) return null
                      return (
                        <a key={social.key} href={href} target="_blank" rel="noreferrer" className="underline">
                          {social.label}
                        </a>
                      )
                    })}
                  </div>
                  {filled.length === 0 ? (
                    <p className="text-micro text-muted">No analysis recorded for this competitor yet.</p>
                  ) : (
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {filled.map((field) => (
                        <div key={field.key}>
                          <dt className="text-micro font-medium text-muted">{field.label}</dt>
                          <dd className="text-meta text-ink">{analysis[field.key]}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </CardBody>
              </Card>
            )
          })}
        </div>
      )}

      {ordered.length > 0 ? (
        <Card className="mt-6">
          <CardHeader title="Side by side" description={`Your profile against each competitor record.`} />
          <div className="overflow-x-auto px-5 py-4">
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
          {comparison.gaps.length > 0 ? (
            <CardBody className="border-t border-line">
              <p className="text-meta font-medium text-ink">Where the picture is still thin</p>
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
      ) : null}
    </div>
  )
}
