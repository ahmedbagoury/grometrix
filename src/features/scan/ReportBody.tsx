import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { INCOMPLETE_LINE, evidenceLabel, modelSummary, pageFor, readingIncomplete, scanCounts, type ScanReport } from '@/domain/scan'
import {
  checkStatus,
  readActions,
  splitLimits,
  summarise,
  uniqueScreenshots,
  type Finding,
  type StatusKey,
} from './reportModel'

const statusLabel: Record<StatusKey, string> = {
  critical: 'Critical',
  'needs-improvement': 'Needs improvement',
  good: 'Good',
  opportunity: 'Opportunity',
  unknown: 'Not known',
}

const statusTone: Record<StatusKey, 'critical' | 'warning' | 'success' | 'info' | 'neutral'> = {
  critical: 'critical',
  'needs-improvement': 'warning',
  good: 'success',
  opportunity: 'info',
  unknown: 'neutral',
}

/** Status is never carried by colour alone: the word is always there, and the
 *  marker gives it a second, non-colour cue. */
const statusMark: Record<StatusKey, string> = {
  critical: '●',
  'needs-improvement': '◐',
  good: '✓',
  opportunity: '◆',
  unknown: '○',
}

export function StatusPill({ status, className }: { status: StatusKey; className?: string }) {
  return (
    <Badge tone={statusTone[status]} className={cn('gap-1.5 whitespace-nowrap', className)}>
      <span aria-hidden>{statusMark[status]}</span>
      {statusLabel[status]}
    </Badge>
  )
}

function Evidence({ url, quote }: { url: string | null; quote?: string }) {
  if (!url) return <p className="mt-1.5 text-micro text-muted">No page recorded behind this point.</p>
  return (
    <p className="mt-1.5 text-micro text-muted">
      <a href={url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2 hover:text-ink">
        {evidenceLabel(url)}
      </a>
      {quote ? <span> · “{quote}”</span> : null}
    </p>
  )
}

/** The render of the page a finding cites, or a plain sentence when it is missing. */
function Shot({ report, url }: { report: ScanReport; url: string | null }) {
  const [failed, setFailed] = useState(false)
  const page = pageFor(report, url)
  if (!url) return null
  if (failed || !page?.screenshotUrl) {
    return <p className="mt-2 text-micro text-muted">The screenshot of {evidenceLabel(url)} did not render.</p>
  }
  return (
    <figure className="mt-3">
      <img
        src={page.screenshotUrl}
        alt={`Screenshot of ${evidenceLabel(url)}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full rounded-card border border-line"
      />
      <figcaption className="mt-1.5 text-micro text-muted">Screenshot of {evidenceLabel(url)}</figcaption>
    </figure>
  )
}

function FindingCard({
  finding,
  index,
  report,
  repeatOf,
}: {
  finding: Finding
  index: number
  report: ScanReport
  repeatOf: number | null
}) {
  const hasImage = Boolean(finding.sourceUrl) && repeatOf === null && Boolean(pageFor(report, finding.sourceUrl)?.screenshotUrl)
  return (
    <article className="border-b border-line py-6 first:pt-0 last:border-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h4 className="max-w-[46rem] text-card text-ink">
          <span className="mr-2 text-muted">{index}.</span>
          {finding.title}
        </h4>
        <div className="flex shrink-0 items-center gap-2">
          <StatusPill status={finding.status} />
          {finding.priority !== 'none' ? (
            <Badge tone={finding.priority === 'critical' ? 'critical' : 'neutral'}>Priority: {finding.priority}</Badge>
          ) : null}
        </div>
      </div>

      <div className={hasImage ? 'mt-3 grid gap-6 lg:grid-cols-5' : 'mt-3'}>
        <div className={hasImage ? 'lg:col-span-3' : ''}>
          <dl className="space-y-3">
            <div>
              <dt className="text-micro font-medium uppercase tracking-wide text-muted">What we observed</dt>
              <dd className="mt-1 text-body text-ink">{finding.observed}</dd>
            </div>
            {finding.impact ? (
              <div>
                <dt className="text-micro font-medium uppercase tracking-wide text-muted">Why it matters</dt>
                <dd className="mt-1 text-body text-ink">{finding.impact}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-micro font-medium uppercase tracking-wide text-muted">Evidence</dt>
              <dd>
                <Evidence url={finding.sourceUrl} quote={finding.quote} />
                {finding.alsoSeenAt && finding.alsoSeenAt.length > 0 ? (
                  <p className="mt-1 text-micro text-muted">
                    Also seen on{' '}
                    {finding.alsoSeenAt.map((url, i) => (
                      <span key={url}>
                        {i > 0 ? ', ' : ''}
                        <a className="underline decoration-line underline-offset-2 hover:text-ink" href={url} target="_blank" rel="noreferrer">
                          {url.replace(/^https?:\/\//, '')}
                        </a>
                      </span>
                    ))}
                  </p>
                ) : null}
              </dd>
            </div>
            {finding.closes ? (
              <div>
                <dt className="text-micro font-medium uppercase tracking-wide text-muted">What closes it</dt>
                <dd className="mt-1 text-body text-ink">{finding.closes}</dd>
              </div>
            ) : null}
            {finding.service ? (
              <div className="flex items-center gap-2 pt-1">
                <span className="text-micro text-muted">Expertise needed</span>
                <Badge tone="accent">{finding.service}</Badge>
              </div>
            ) : null}
            {!hasImage && repeatOf !== null ? (
              <p className="text-micro text-muted">The page behind this finding is shown at finding {repeatOf}.</p>
            ) : null}
          </dl>
        </div>
        {hasImage ? (
          <div className="lg:col-span-2">
            <Shot report={report} url={finding.sourceUrl} />
          </div>
        ) : null}
      </div>
    </article>
  )
}

function groupFindings(findings: Finding[]): { title: string; items: { finding: Finding; number: number }[] }[] {
  const groups = new Map<string, { finding: Finding; number: number }[]>()
  findings.forEach((finding, index) => {
    const key = finding.service || 'Site, content and clarity'
    const list = groups.get(key) ?? []
    list.push({ finding, number: index + 1 })
    groups.set(key, list)
  })
  return [...groups.entries()].map(([title, items]) => ({ title, items }))
}

/**
 * The report's sections. The client's page shows one at a time; the printed
 * report always contains all of them, so a PDF never depends on which tab
 * happened to be open when it was printed.
 */
export type ReportSection = 'overview' | 'findings' | 'competitors' | 'actions' | 'method'

export const REPORT_SECTIONS: { key: ReportSection; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'findings', label: 'Findings' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'actions', label: 'Actions' },
  { key: 'method', label: 'Method' },
]

/**
 * The report body, shared by the consultant's view and the client's link, so
 * both read the same way. Nothing here adds a claim the report did not make:
 * every part is the scanner's own sentence, split for reading.
 */
export function ReportBody({
  report,
  onRetry,
  retrying,
  section,
}: {
  report: ScanReport
  onRetry?: () => void
  retrying?: boolean
  /** When set, only that section is shown on screen. Printing ignores it. */
  section?: ReportSection
}) {
  const summary = summarise(report)
  const actions = readActions(report)
  // One defect reads once: findings that describe the same thing arrive merged,
  // with the other page kept as further evidence.
  const { findings, limits } = splitLimits(report)
  const shots = uniqueScreenshots(findings)
  const groups = groupFindings(findings)
  const criticalFindings = findings.filter((finding) => finding.status === 'critical')
  const counts = scanCounts(report)
  // No section given means "show everything", which is what the consultant's
  // own view does. print:block makes every panel visible on paper.
  const panel = (key: ReportSection) =>
    section === undefined || section === key ? '' : 'hidden print:block'

  return (
    <div className="space-y-6">
      <div className={panel('overview')}>
      {/* A report whose written reading failed never looks finished. */}
      {readingIncomplete(report) ? (
        <div role="status" className="rounded-card border border-critical/40 bg-critical/5 px-4 py-3">
          <p className="flex items-center gap-2 text-card text-ink">
            <span aria-hidden className="text-critical">
              ▲
            </span>
            {report.model?.mode === 'pending' ? 'Written reading being prepared' : 'Incomplete scan'}
          </p>
          <p className="mt-1 max-w-[62rem] text-meta text-ink">{INCOMPLETE_LINE}</p>
          {onRetry ? (
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
                Run the scan again
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Executive summary: the situation in half a minute. */}
      <Card>
        <CardHeader title="The situation in half a minute" description="Counts and the first three moves, read from the findings below." />
        <CardBody className="space-y-5">
          <div>
            <p className="max-w-[62rem] text-body text-ink">{report.business.whatItIs || 'Not known from the site.'}</p>
            <p className="mt-2 text-meta text-muted">
              <span className="font-medium text-ink">Who it is for: </span>
              {report.business.audience || 'not known from the site'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Critical issues', value: summary.critical, status: 'critical' as StatusKey },
              { label: 'Need improvement', value: summary.improvements, status: 'needs-improvement' as StatusKey },
              { label: 'Opportunities', value: summary.opportunities, status: 'opportunity' as StatusKey },
              { label: 'Checks passing', value: summary.positive, status: 'good' as StatusKey },
            ].map((tile) => (
              <div key={tile.label} className="rounded-card border border-line bg-canvas px-3 py-3">
                <p className="text-kpi leading-none text-ink">{tile.value}</p>
                <p className="mt-1 flex items-center gap-1.5 text-micro text-muted">
                  <span aria-hidden>{statusMark[tile.status]}</span>
                  {tile.label}
                </p>
              </div>
            ))}
          </div>
          <p className="text-body text-ink">
            {counts.passing} of {report.checks.length} checks pass, {counts.failing} are broken
            {counts.unknown > 0 ? `, ${counts.unknown} could not be read` : ''}.
          </p>
          {criticalFindings.length > 0 ? (
            <p className="text-body text-ink">
              <span className="font-medium">Most serious: </span>
              {criticalFindings[0].title}.
            </p>
          ) : null}
          {summary.top.length > 0 ? (
            <div>
              <p className="text-micro font-medium uppercase tracking-wide text-muted">First three moves</p>
              <ol className="mt-2 space-y-2">
                {summary.top.map((step) => (
                  <li key={`${step.order}-${step.text}`} className="flex items-start gap-3">
                    <StatusPill status={step.status} className="shrink-0" />
                    <span className="text-body text-ink">{step.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {report.model.used ? <p className="whitespace-nowrap text-micro text-muted">{modelSummary(report)}</p> : null}
        </CardBody>
      </Card>
      </div>

      <div className={panel('findings')}>
      <Card>
        <CardHeader
          title="Findings"
          description="Grouped by the expertise each one needs. Every finding names the page it came from."
          action={
            <span className="text-micro text-muted">
              {findings.length} findings · {report.pages.length} pages read
            </span>
          }
        />
        <CardBody>
          {findings.length === 0 ? (
            <p className="text-body text-muted">No finding was recorded. That is not the same as a clean site.</p>
          ) : (
            <div className="space-y-8">
              {groups.map((group) => (
                <section key={group.title}>
                  <div className="mb-3 flex items-center gap-3">
                    <h3 className="text-section text-ink">{group.title}</h3>
                    <span className="h-px flex-1 bg-line" aria-hidden />
                    <span className="text-micro text-muted">{group.items.length}</span>
                  </div>
                  {group.items.map(({ finding, number }) => (
                    <FindingCard
                      key={finding.id}
                      finding={finding}
                      index={number}
                      report={report}
                      repeatOf={shots.get(finding.sourceUrl ?? '') !== undefined && shots.get(finding.sourceUrl ?? '') !== number
                        ? (shots.get(finding.sourceUrl ?? '') as number)
                        : null}
                    />
                  ))}
                </section>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
      </div>

      <div className={panel('actions')}>
      <Card>
        <CardHeader title="What to do, in this order" description="One step per line. Nothing here needs a decision first." />
        <CardBody>
          <ol className="space-y-4">
            {actions.map((action) => (
              <li key={`${action.order}-${action.text}`} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-micro font-medium text-accent-ink">
                  {action.order}
                </span>
                <div>
                  <p className="text-body text-ink">{action.text}</p>
                  {action.band ? <p className="mt-0.5 text-micro text-muted">{action.band}</p> : null}
                  {action.sourceUrl ? <Evidence url={action.sourceUrl} /> : null}
                </div>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>
      </div>

      {limits.length > 0 ? (
        <div className={panel('findings')}>
        <Card>
          <CardHeader
            title="What this reading does not cover"
            description="Limits of this scan, not faults in the business. Kept separate so they are not read as findings."
          />
          <CardBody>
            <ul className="space-y-3">
              {limits.map((limit) => (
                <li key={limit.id} className="flex items-start gap-3">
                  <StatusPill status="unknown" className="shrink-0" />
                  <span className="text-body text-ink">{limit.observed}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        </div>
      ) : null}

      <div className={panel('competitors')}>
        <Card>
          <CardHeader
            title="Competitors"
            description="The same checks, run on businesses selling the same thing in the same country."
          />
          <CardBody>
            <p className="text-body text-ink">No comparable set for this report.</p>
            <p className="mt-2 max-w-[62rem] text-meta text-muted">
              This tab is left empty on purpose. It is filled only with businesses that can be measured the same way
              this site was, in the same country and the same currency, each row carrying the page it came from and the
              date it was read. Nothing here is estimated or inferred.
            </p>
          </CardBody>
        </Card>
      </div>

      <div className={panel('method')}>
      <Card>
        <CardHeader
          title="How this was read"
          description="Every check, including the ones that passed, so the report can be argued with."
        />
        <CardBody>
          <ul className="divide-y divide-line">
            {report.checks.map((check) => (
              <li key={check.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-meta font-medium text-ink">{check.label}</p>
                  <p className="text-micro text-muted">{check.detail}</p>
                </div>
                <StatusPill status={checkStatus[check.state]} />
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-meta font-medium text-ink">Pages read</p>
            <ul className="mt-1 space-y-1">
              {report.pages.map((page) => (
                <li key={page.url} className="text-micro text-muted">
                  <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink">
                    {evidenceLabel(page.url)} <ExternalLink size={11} aria-hidden />
                  </a>
                  {' · '}
                  {page.status ?? 'no response'} · {page.words} words
                  {page.prices.length > 0 ? ` · ${page.prices.length} prices` : ''}
                  {page.screenshotUrl ? '' : ' · screenshot did not render'}
                </li>
              ))}
            </ul>
          </div>
        </CardBody>
      </Card>
      </div>
    </div>
  )
}
