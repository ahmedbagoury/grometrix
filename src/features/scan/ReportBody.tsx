import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import {
  incompleteLine,
  evidenceLabel,
  isUnknown,
  type ScanCheck,
  type ScanPage,
  pageFor,
  readingIncomplete,
  scanCounts,
  type ScanCompetitor,
  type ScanReport,
} from '@/domain/scan'
import {
  actionPlan,
  readActions,
  everyFinding,
  relatedFindings,
  summarise,
  type Finding,
  type PriorityKey,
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
  related = [],
  open,
  onToggle,
}: {
  finding: Finding
  index: number
  report: ScanReport
  related?: Finding[]
  open: boolean
  onToggle: () => void
}) {
  const hasImage = Boolean(finding.sourceUrl) && Boolean(pageFor(report, finding.sourceUrl)?.screenshotUrl)
  const behind = finding.sourceUrl ? pageFor(report, finding.sourceUrl) : undefined
  const behindUnread = behind ? !readOutcome(behind).read : false
  const detailId = `finding-detail-${finding.id}`
  return (
    <article id={`finding-${finding.id}`} tabIndex={-1} className="scroll-mt-32 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 w-6 shrink-0 text-[13px] font-semibold tabular text-muted">{index}.</span>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={detailId}
            className="flex w-full items-start justify-between gap-3 rounded-btn text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold leading-snug text-ink sm:text-[18px]">{finding.title}</span>
              {!open && saysSomethingNew(finding.impact, finding.title) ? (
                <span className="mt-1 block max-w-[62ch] text-[13px] leading-relaxed text-muted print:hidden">{finding.impact}</span>
              ) : null}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span aria-hidden className="w-3 text-right text-[13px] text-muted">{open ? '\u2212' : '+'}</span>
            </span>
          </button>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted print:hidden">
            {finding.service ? <span className="rounded-btn bg-canvas px-2 py-0.5 font-medium text-ink">{finding.service}</span> : null}
            {finding.priority !== 'none' ? (
              <span className={finding.priority === 'critical' ? 'font-medium text-critical' : 'font-medium text-ink'}>
                {finding.priority === 'critical' ? 'Critical' : `${finding.priority[0].toUpperCase()}${finding.priority.slice(1)} priority`}
              </span>
            ) : null}
            {finding.sourceUrl ? <span>{evidenceLabel(finding.sourceUrl)}</span> : null}
            {hasImage ? <span>Saved screenshot</span> : null}
          </div>

          <div id={detailId} className={open ? 'mt-3' : 'mt-3 hidden print:block'}>
            <div className={hasImage ? 'finding-media grid gap-6 lg:grid-cols-5' : ''}>
              <div className={hasImage ? 'lg:col-span-3' : ''}>
                <dl className="space-y-3">
                  {saysSomethingNew(finding.observed, finding.title) ? (
                    <div>
                      <dt className="text-micro font-medium uppercase tracking-wide text-muted">What we observed</dt>
                      <dd className="mt-1 text-body text-ink">{finding.observed}</dd>
                    </div>
                  ) : null}
                  {saysSomethingNew(finding.impact, finding.observed) && saysSomethingNew(finding.impact, finding.title) ? (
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
                  {behindUnread && behind ? (
                    <div>
                      <dt className="text-micro font-medium uppercase tracking-wide text-muted">About this page</dt>
                      <dd className="mt-1 text-meta text-muted">
                        {evidenceLabel(behind.url)} was {readOutcome(behind).line}. Read this finding as what the scan could see, not as a verdict on the page.
                      </dd>
                    </div>
                  ) : null}
                  {related.length > 0 ? (
                    <div>
                      <dt className="text-micro font-medium uppercase tracking-wide text-muted">Related evidence</dt>
                      <dd className="mt-1 text-meta text-muted">
                        Kept as a separate finding. The same thing was read on{' '}
                        {related.map((sibling, i) => (
                          <span key={sibling.id}>
                            {i > 0 ? ', ' : ''}
                            {sibling.sourceUrl ? (
                              <a className="underline decoration-line underline-offset-2 hover:text-ink" href={sibling.sourceUrl} target="_blank" rel="noreferrer">
                                {evidenceLabel(sibling.sourceUrl)}
                              </a>
                            ) : (
                              'no named page'
                            )}
                          </span>
                        ))}
                        .
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
              {hasImage ? (
                <div className="lg:col-span-2">
                  <Shot report={report} url={finding.sourceUrl} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

function readDate(iso: string | undefined): string {
  if (!iso) return 'date not recorded'
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * The comparator set, one row per check, the client and each comparator side by
 * side. There is no score, no ranking and no "better than": a row carries what
 * was read, where it was read, and when. A check the client has no equivalent
 * for says so instead of being scored as a win or a loss.
 */
/** True when `line` adds something the reader has not just been told. */
function saysSomethingNew(line: string | undefined, alreadySaid: string | undefined): boolean {
  const norm = (text: string | undefined) =>
    (text ?? '').replace(/\s+/g, ' ').trim().replace(/[.\u2026]+$/, '').toLowerCase()
  const a = norm(line)
  if (!a) return false
  return a !== norm(alreadySaid)
}

const matrixWord: Record<'pass' | 'fail' | 'unknown', string> = {
  pass: 'Yes',
  fail: 'No',
  unknown: 'Not measured',
}

const matrixTone: Record<'pass' | 'fail' | 'unknown', 'success' | 'critical' | 'neutral'> = {
  pass: 'success',
  fail: 'critical',
  unknown: 'neutral',
}

/** Never colour alone: the word is in the badge and the mark repeats it. */
const matrixMark: Record<'pass' | 'fail' | 'unknown', string> = {
  pass: '\u2713',
  fail: '\u2715',
  unknown: '\u25cb',
}

function MatrixBadge({ state }: { state: 'pass' | 'fail' | 'unknown' }) {
  return (
    <Badge tone={matrixTone[state]} className="gap-1 whitespace-nowrap">
      <span aria-hidden>{matrixMark[state]}</span>
      {matrixWord[state]}
    </Badge>
  )
}

/** The domain, for a column label a phone can hold. */
function shortName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').split('.')[0]
  } catch {
    return url.replace(/^https?:\/\//, '')
  }
}

function pagesTouched(competitor: ScanCompetitor): number {
  return new Set(competitor.checks.map((check) => check.evidenceUrl).filter(Boolean)).size
}

function CompetitorTable({ report, competitors }: { report: ScanReport; competitors: ScanCompetitor[] }) {
  const clientById = new Map(report.checks.map((check) => [check.id, check]))
  // A check can only be a Yes or a No when the page behind it was read. Where
  // the scan never got the page, this site's own column says that instead of
  // repeating a verdict the scan could not have formed.
  const pageByUrl = new Map(report.pages.map((page) => [page.url.replace(/\/$/, ''), page]))
  const unreadPageFor = (check: ScanCheck): ScanPage | undefined => {
    if (!check.evidenceUrl) return undefined
    const page = pageByUrl.get(check.evidenceUrl.replace(/\/$/, ''))
    return page && !readOutcome(page).read ? page : undefined
  }
  const clientState = (check: ScanCheck): 'pass' | 'fail' | 'unknown' =>
    unreadPageFor(check) ? 'unknown' : check.state
  const clientDetail = (check: ScanCheck): string => {
    const page = unreadPageFor(check)
    return page ? 'The page was not read.' : check.detail
  }
  const ids: string[] = []
  const labels = new Map<string, string>()
  for (const check of report.checks) {
    ids.push(check.id)
    labels.set(check.id, check.label)
  }
  for (const competitor of competitors) {
    for (const check of competitor.checks) {
      if (!ids.includes(check.id)) ids.push(check.id)
      labels.set(check.id, check.label)
    }
  }

  const readOn = readDate(report.competitorsReadAt ?? report.fetchedAt)
  const reached = competitors.filter((competitor) => competitor.reached)

  // Currency comes from the prices each site writes, not from an assumption
  // about where it sells.
  const currencies = new Set(
    competitors.map((competitor) => competitor.currency).filter((value): value is string => Boolean(value)),
  )

  // Every line below is counted from the cells in the matrix. Nothing is scored,
  // ranked or inferred.
  const theyDoThis: { label: string; doers: string[] }[] = []
  const onlyHere: { label: string; total: number }[] = []
  const unmeasured: { label: string; who: string[] }[] = []
  for (const id of ids) {
    const client = clientById.get(id)
    const label = labels.get(id) ?? id
    const passing = reached.filter((competitor) => competitor.checks.find((check) => check.id === id)?.state === 'pass')
    const failing = reached.filter((competitor) => competitor.checks.find((check) => check.id === id)?.state === 'fail')
    const missing = reached.filter((competitor) => {
      const found = competitor.checks.find((check) => check.id === id)
      return !found || found.state === 'unknown'
    })
    const clientNow = client ? clientState(client) : null
    if (clientNow === 'fail' && passing.length > 0) {
      theyDoThis.push({ label, doers: passing.map((competitor) => evidenceLabel(competitor.finalUrl)) })
    }
    if (clientNow === 'pass' && reached.length > 0 && failing.length === reached.length) {
      onlyHere.push({ label, total: reached.length })
    }
    if (missing.length > 0) unmeasured.push({ label, who: missing.map((competitor) => evidenceLabel(competitor.finalUrl)) })
  }

  return (
    <div>
      <p className="max-w-[62rem] text-meta text-muted">
        Read on {readOn}. Each column names the page each result came from.
        {currencies.size > 1
          ? ` Prices are written in ${[...currencies].join(', ')}, so price rows are shown as written rather than compared.`
          : currencies.size === 1
            ? ` Prices are written in ${[...currencies][0]}.`
            : ''}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {competitors.map((competitor) => (
          <div key={competitor.url} className="rounded-card border border-line px-4 py-3">
            <a
              href={competitor.finalUrl}
              target="_blank"
              rel="noreferrer"
              className="text-meta font-medium text-ink underline decoration-line underline-offset-2 hover:decoration-ink [overflow-wrap:anywhere]"
            >
              {competitor.businessName}
            </a>
            <p className="mt-1 text-micro text-muted [overflow-wrap:anywhere]">{evidenceLabel(competitor.finalUrl)}</p>
            {competitor.reason ? <p className="mt-2 text-micro text-muted">{competitor.reason}</p> : null}
            <p className="mt-2 text-micro text-muted">
              {competitor.reached
                ? `${pagesTouched(competitor)} ${pagesTouched(competitor) === 1 ? 'page' : 'pages'} inspected \u00b7 read ${readDate(competitor.readAt)}`
                : 'The site did not answer, so nothing was inspected.'}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 hidden overflow-x-auto md:block print:block">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-meta">
          <thead>
            <tr className="border-b border-line text-left align-bottom">
              <th className="sticky left-0 z-10 w-[22%] bg-surface py-2 pr-3 font-medium text-ink">What was checked</th>
              <th className="py-2 pr-3 font-medium text-ink [overflow-wrap:anywhere]">
                This site
                <span className="block text-micro font-normal text-muted">
                  {evidenceLabel(report.finalUrl || report.url)} · read {readDate(report.fetchedAt)}
                </span>
              </th>
              {competitors.map((competitor) => (
                <th key={competitor.url} className="py-2 pr-3 font-medium text-ink [overflow-wrap:anywhere]">
                  {competitor.businessName}
                  <span className="block text-micro font-normal text-muted">
                    {competitor.reached ? `read ${readDate(competitor.readAt)}` : 'did not answer'}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => {
              const client = clientById.get(id)
              return (
                <tr key={id} className="border-b border-line align-top">
                  <td className="sticky left-0 z-10 bg-surface py-3 pr-3 text-ink">{labels.get(id) ?? id}</td>
                  <td className="py-3 pr-3 [overflow-wrap:anywhere]">
                    {client ? (
                      <>
                        <MatrixBadge state={clientState(client)} />
                        <span className="mt-1 block text-micro text-muted">
                          <CellDetail text={clientDetail(client)} />
                        </span>
                        {client.evidenceUrl ? (
                          <a
                            href={client.evidenceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 block text-micro text-muted underline decoration-line underline-offset-2 hover:text-ink"
                          >
                            <EvidenceLabel url={client.evidenceUrl} />
                          </a>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-micro text-muted">This site has no equivalent to check.</span>
                    )}
                  </td>
                  {competitors.map((competitor) => {
                    const found = competitor.checks.find((check) => check.id === id)
                    return (
                      <td key={competitor.url + id} className="py-3 pr-3 [overflow-wrap:anywhere]">
                        {!competitor.reached ? (
                          <span className="text-micro text-muted">The site did not answer, so nothing was read.</span>
                        ) : found ? (
                          <>
                            <MatrixBadge state={found.state} />
                            <span className="mt-1 block text-micro text-muted">
                              <CellDetail text={found.detail} />
                            </span>
                            {found.evidenceUrl ? (
                              <a
                                href={found.evidenceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-0.5 block text-micro text-muted underline decoration-line underline-offset-2 hover:text-ink"
                              >
                                <EvidenceLabel url={found.evidenceUrl} />
                              </a>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-micro text-muted">Not measured on this site.</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* A table needs width. On a phone the same comparison is read one check
          at a time: the four answers side by side, detail on tap, nothing to
          scroll sideways. */}
      <p className="mt-4 text-micro text-muted md:hidden print:hidden">Tap a check to read what each site did.</p>
      <ul className="mt-2 divide-y divide-line md:hidden print:hidden">
        {ids.map((id) => {
          const client = clientById.get(id)
          const cells = [
            {
              key: 'this',
              short: 'This site',
              state: client ? clientState(client) : ('unknown' as const),
              detail: client ? clientDetail(client) : 'This site has no equivalent to check.',
              url: client?.evidenceUrl ?? null,
            },
            ...competitors.map((competitor) => {
              const found = competitor.checks.find((check) => check.id === id)
              return {
                key: competitor.url,
                short: shortName(competitor.finalUrl),
                state: !competitor.reached ? ('unknown' as const) : found ? found.state : ('unknown' as const),
                detail: !competitor.reached
                  ? 'The site did not answer, so nothing was read.'
                  : found
                    ? found.detail
                    : 'Not measured on this site.',
                url: found?.evidenceUrl ?? null,
              }
            }),
          ]
          return (
            <li key={id} className="py-3">
              <details>
                <summary className="cursor-pointer list-none">
                  <span className="text-meta font-medium text-ink">{labels.get(id) ?? id}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {cells.map((cell) => (
                      <span
                        key={cell.key}
                        className="inline-flex items-center gap-1 rounded-btn border border-line px-1.5 py-0.5 text-[11px] text-muted"
                      >
                        <span className="max-w-[86px] truncate">{cell.short}</span>
                        <MatrixBadge state={cell.state} />
                      </span>
                    ))}
                  </span>
                </summary>
                <ul className="mt-2 space-y-2">
                  {cells.map((cell) => (
                    <li key={cell.key}>
                      <p className="text-micro font-medium text-ink">{cell.short}</p>
                      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                        <MatrixBadge state={cell.state} />
                        <span className="text-micro text-muted">{cell.detail}</span>
                      </div>
                      {cell.url ? (
                        <a
                          href={cell.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 inline-block text-micro text-muted underline decoration-line underline-offset-2 hover:text-ink"
                        >
                          {evidenceLabel(cell.url)}
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )
        })}
      </ul>

      {theyDoThis.length > 0 || onlyHere.length > 0 || unmeasured.length > 0 ? (
        <div className="mt-6 space-y-4 border-t border-line pt-4">
          {theyDoThis.length > 0 ? (
            <div>
              <p className="text-micro font-medium uppercase tracking-wide text-muted">
                Where a competitor does something this site does not
              </p>
              <ul className="mt-2 space-y-2">
                {theyDoThis.map((item) => (
                  <li key={item.label} className="max-w-[62rem] text-meta text-ink">
                    {item.label}.{' '}
                    <span className="text-muted">
                      {item.doers.length} of {reached.length} competitors {item.doers.length === 1 ? 'does' : 'do'} this: {item.doers.join('; ')}.
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {onlyHere.length > 0 ? (
            <div>
              <p className="text-micro font-medium uppercase tracking-wide text-muted">
                Where this site already does something none of them does
              </p>
              <ul className="mt-2 space-y-1">
                {onlyHere.map((item) => (
                  <li key={item.label} className="text-meta text-ink">
                    {item.label}. <span className="text-muted">Yes here, No on all {item.total}.</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {unmeasured.length > 0 ? (
            <div>
              <p className="text-micro font-medium uppercase tracking-wide text-muted">Missing information</p>
              <ul className="mt-2 space-y-1">
                {unmeasured.map((item) => (
                  <li key={item.label} className="text-meta text-ink">
                    {item.label}.{' '}
                    <span className="text-muted">Not measured on: {item.who.join('; ')}.</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-micro text-muted">
            A cell is Yes, No or Not measured, and every one of them names the page it came from. Nothing here is scored or
            ranked, and no competitor is called better or worse.
          </p>
        </div>
      ) : null}
    </div>
  )
}

/**
 * The report's sections. The client's page shows one at a time; the printed
 * report always contains all of them, so a PDF never depends on which tab
 * happened to be open when it was printed.
 */
export type ReportSection = 'overview' | 'findings' | 'competitors' | 'actions' | 'method' | 'evidence'

export const REPORT_SECTIONS: { key: ReportSection; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'findings', label: 'Findings' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'actions', label: 'Actions' },
  { key: 'method', label: 'Method' },
  { key: 'evidence', label: 'Evidence & Sources' },
]

type SectionFilters = { priority?: string; finding?: string; read?: string }
export function useReportSection() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('section')
  const section = REPORT_SECTIONS.find(entry => entry.key === asked)?.key ?? 'overview'
  const filters = { priority: params.get('priority') ?? '', finding: params.get('finding') ?? '', read: params.get('read') ?? '' }
  const open = (next: ReportSection, selected: SectionFilters = {}) => {
    setParams(next === 'overview' ? {} : { section: next, ...selected })
    requestAnimationFrame(() => {
      const focus = selected.finding ? document.getElementById('finding-' + selected.finding) : null
      const fallback = document.getElementById('report-section-start')
      const target = focus && focus.getClientRects().length ? focus : fallback
      target?.scrollIntoView({ block: 'start' })
      target?.focus({ preventScroll: true })
    })
  }
  return { section, filters, open }
}

type ReportNav = ReturnType<typeof useReportSection>
export function ReportNavigation({ nav, extra }: { nav: ReportNav; extra?: ReactNode }) {
  return (
    <nav aria-label="Report sections" className="sticky top-0 z-20 mb-6 rounded-card border border-line bg-white p-1.5 print:hidden sm:p-2">
      <div className="flex flex-wrap gap-1">
        {REPORT_SECTIONS.map(entry => (
          <button type="button" key={entry.key} aria-current={nav.section === entry.key ? 'page' : undefined}
            onClick={() => nav.open(entry.key)}
            className={cn('min-h-10 rounded-btn px-2.5 py-2 text-[12px] font-medium transition-colors duration-150 sm:px-3.5 sm:text-[13px]',
              nav.section === entry.key ? 'bg-ink text-white' : 'text-muted hover:bg-canvas hover:text-ink')}>
            {entry.label}
          </button>
        ))}
        {extra ? <div className="ml-auto flex items-center">{extra}</div> : null}
      </div>
    </nav>
  )
}

export function ReportPager({ nav }: {nav: ReportNav}) {
  const i = REPORT_SECTIONS.findIndex(entry => entry.key === nav.section)
  const previous = REPORT_SECTIONS[i - 1], next = REPORT_SECTIONS[i + 1]
  return (<nav aria-label="Adjacent report sections" className="mt-8 flex flex-wrap justify-between gap-3 border-t border-line pt-4 print:hidden">
    {previous ? <Button variant="ghost" size="sm" onClick={() => nav.open(previous.key)}>← {previous.label}</Button> : <span />}
    {next ? <Button variant="secondary" size="sm" onClick={() => nav.open(next.key)}>{next.label} →</Button> : null}
  </nav>)
}

export function ReportIdentity({ name, report, revision, tools }: { name: string; report: ScanReport; revision?: number | null; tools?: ReactNode }) {
  const url = report.finalUrl || report.url
  return (<header className="mb-4 rounded-card bg-ink p-4 sm:mb-5 sm:p-7 print:rounded-none print:bg-white print:p-0">
    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-accent print:text-ink"><span className="h-2 w-2 rounded-full bg-accent print:hidden" aria-hidden />GROMETRIX <span className="text-white/50 print:text-muted">/</span> Website audit</p>
    <div className="mt-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="break-words text-[30px] font-semibold leading-[1.08] tracking-tight text-white sm:text-[36px] print:text-ink">{name}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/80 sm:text-[13px] print:text-muted">
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 break-all underline-offset-4 hover:underline">{evidenceLabel(url)} <ExternalLink size={12} className="shrink-0" aria-hidden /></a>
          <time dateTime={report.fetchedAt}>Read {readDate(report.fetchedAt)}</time>
          {typeof revision === 'number' ? <span>Version {revision}</span> : null}
        </p>
      </div>
      {tools ? <div className="shrink-0 print:hidden">{tools}</div> : null}
    </div>
  </header>)
}

function SectionOverview({ report, findings, nav }: {report: ScanReport; findings: Finding[]; nav: ReportNav}) {
  const distinctPages = new Set(report.pages.filter(page => page.words > 0 && !page.error).map(page => page.url.replace(/\/$/, ''))).size
  const peers = new Set((report.competitors ?? []).filter(peer => peer.reached && peer.checks.length > 0).map(peer => peer.finalUrl.replace(/\/$/, ''))).size
  const critical = findings.filter(finding => finding.priority === 'critical').length
  const high = findings.filter(finding => finding.priority === 'high').length
  const unreadHere = new Set(report.pages.filter(page => !readOutcome(page).read).map(page => page.url))
  const moves = actionPlan(readActions(report), findings, unreadHere).sort((a, b) => a.order - b.order)
  const first = moves[0]
  const order = ['critical', 'high', 'medium', 'low', 'none']
  const ranked = [...findings].sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority))
  const worst = ranked[0]
  const rest = ranked.slice(1, 4)
  const audience = report.business.audience
  const statedAudience = !isUnknown(audience) && !/does not say/i.test(audience)
  const market = (report as ScanReport & { discovery?: { market?: string } }).discovery?.market
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-start">
      <div className="space-y-4">
        <section aria-labelledby="what-it-does" className="rounded-card border border-line bg-white p-4 print:break-inside-avoid sm:p-6">
          <h2 id="what-it-does" className="text-[22px] font-semibold leading-tight tracking-tight sm:text-[26px]">What the company does</h2>
          <p className="mt-2 max-w-[62ch] text-[15px] leading-relaxed text-ink">
            {isUnknown(report.business.whatItIs) ? 'The recorded pages do not establish what this business offers.' : report.business.whatItIs}
          </p>
          <p className="mt-3 max-w-[62ch] text-[13px] leading-relaxed text-muted">
            The audit recorded <span className="font-medium text-ink">{findings.length} {findings.length === 1 ? 'finding' : 'findings'}</span> on{' '}
            {distinctPages} {distinctPages === 1 ? 'page' : 'pages'} read and {peers} {peers === 1 ? 'competitor' : 'competitors'} read
            {critical > 0 ? `, ${critical} marked critical` : ''}
            {high > 0 ? `, ${high} marked high priority` : ''}.
          </p>
        </section>

        {worst ? (
          <section aria-labelledby="top-problem" className="rounded-card border border-line bg-white p-4 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">The problem that costs the most</p>
            <h2 id="top-problem" className="mt-1 max-w-[52ch] text-[18px] font-semibold leading-snug tracking-tight sm:text-[21px]">{worst.title}</h2>
            <p className="mt-2 max-w-[62ch] text-[14px] leading-relaxed text-muted">{worst.impact || worst.observed}</p>
            {worst.sourceUrl ? <p className="mt-2 text-[12px] text-muted">Read on {evidenceLabel(worst.sourceUrl)}</p> : null}
            <button type="button" onClick={() => nav.open('findings', { finding: worst.id })} className="mt-3 rounded-btn text-[13px] font-semibold text-ink underline underline-offset-4">
              See all {findings.length} findings →
            </button>
          </section>
        ) : null}

        <section aria-labelledby="who-it-serves" className="rounded-card border border-line bg-white p-4 sm:p-6">
          <h2 id="who-it-serves" className="text-[15px] font-semibold tracking-tight">Who it serves</h2>
          <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-muted">{statedAudience ? audience : 'The pages read do not say who this is for.'}</p>
          {market && !market.startsWith('the country') ? <p className="mt-2 text-[13px] text-muted">Comparison market: {market}</p> : null}
        </section>
      </div>

      <div className="space-y-4 lg:sticky lg:top-24">
        <section aria-labelledby="first-move" className="rounded-card border border-line bg-accent-soft p-4 print:break-inside-avoid sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-accent-ink">Recommended first move</p>
          <h2 id="first-move" className="mt-2 text-[19px] font-semibold leading-tight tracking-tight sm:text-[22px]">{first ? first.text : 'No first action was recorded'}</h2>
          {first?.sourceUrl ? <a href={first.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 block break-all text-[13px] text-accent-ink underline underline-offset-2">{evidenceLabel(first.sourceUrl)}</a> : null}
          {first ? <button type="button" className="mt-3 rounded-btn text-[13px] font-semibold text-ink underline underline-offset-4" onClick={() => nav.open('actions')}>See all recommendations →</button> : null}
        </section>

        {rest.length > 0 ? (
          <section aria-labelledby="also-recorded" className="rounded-card border border-line bg-white p-4 print:break-inside-avoid sm:p-5">
            <h2 id="also-recorded" className="text-[15px] font-semibold tracking-tight">Also recorded</h2>
            <ul className="mt-2 divide-y divide-line">
              {rest.map((finding) => (
                <li key={finding.id} className="py-2 first:pt-0 last:pb-0">
                  <button type="button" onClick={() => nav.open('findings', { finding: finding.id })} className="rounded-btn text-left text-[14px] font-medium leading-snug text-ink hover:underline">
                    {finding.title}
                  </button>
                  {finding.sourceUrl ? <p className="mt-0.5 text-[12px] text-muted">{evidenceLabel(finding.sourceUrl)}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}

/** Why a page carries no reading, in the report's own words. */
function readOutcome(page: ScanPage): { read: boolean; line: string } {
  const read = page.words > 0 && !page.error
  if (read) return { read, line: `read, ${page.words} words` }
  if (page.status === 429) return { read, line: 'not read: the site answered 429 (too many requests) during the scan' }
  if (page.status && page.status >= 500) return { read, line: `not read: the site answered ${page.status} during the scan` }
  if (page.status && page.status >= 400) return { read, line: `not read: the site answered ${page.status}` }
  return { read, line: page.error ? `not read: ${page.error}` : 'not read: no response' }
}

/** The domain alone, for a printed table cell that has no room for a path. */
function printHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return evidenceLabel(url)
  }
}

/** Any address inside a cell's own words: whole on screen, the domain on paper. */
function CellDetail({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s,;]+)/g)
  return (
    <>
      {parts.map((part, i) => {
        if (!/^https?:\/\//.test(part)) return <span key={i}>{part}</span>
        const tail = part.match(/[.,;:]+$/)?.[0] ?? ''
        const url = tail ? part.slice(0, -tail.length) : part
        return (
          <span key={i}>
            <span className="print:hidden">{url}</span>
            <span className="hidden print:inline">{printHost(url)}</span>
            {tail}
          </span>
        )
      })}
    </>
  )
}

/** The page a cell was judged on: the full address on screen, the domain on paper. */
function EvidenceLabel({ url }: { url: string }) {
  return (
    <>
      <span className="print:hidden">{evidenceLabel(url)}</span>
      <span className="hidden print:inline">{printHost(url)}</span>
    </>
  )
}

function notReadPages(report: ScanReport): ScanPage[] {
  const seen = new Set<string>()
  return report.pages.filter((page) => {
    const key = page.url.replace(/\/$/, '')
    if (seen.has(key)) return false
    seen.add(key)
    return !readOutcome(page).read
  })
}

function EvidenceSources({ report, onlyRead }: {report: ScanReport; onlyRead: boolean}) {
  const pages = onlyRead ? report.pages.filter(page => page.words > 0 && !page.error) : report.pages
  const verified = [...new Map(pages.map(page => [page.url.replace(/\/$/,''),page])).values()]
  return <Card><CardHeader title="Evidence & Sources" description={onlyRead ? 'Pages that returned a successful read.' : 'Pages the scan tried to read and the evidence it captured.'} />
    <CardBody>{!verified.length ? <p className="text-body text-muted">No pages were recorded for this view.</p> : <ul className="divide-y divide-line">{verified.map(page => <li key={page.url} className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><a className="break-all text-[14px] font-semibold underline-offset-2 hover:underline" href={page.url} target="_blank" rel="noreferrer">{page.title || evidenceLabel(page.url)}</a><p className="break-all text-[12px] text-muted">{evidenceLabel(page.url)} · {readOutcome(page).line}</p>{page.error ? <p className="text-[12px] text-muted">{page.error}</p> : null}</div>{page.screenshotUrl ? <a className="text-[13px] font-medium underline" href={page.screenshotUrl} target="_blank" rel="noreferrer">Open saved screenshot</a> : <span className="text-[12px] text-muted">No saved screenshot</span>}</li>)}</ul>}</CardBody>
  </Card>
}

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
  nav,
}: {
  report: ScanReport
  onRetry?: () => void
  retrying?: boolean
  /** When set, only that section is shown on screen. Printing ignores it. */
  section?: ReportSection
  nav?: ReportNav
}) {
  const summary = summarise(report)
  const actions = readActions(report)
  // One defect reads once: findings that describe the same thing arrive merged,
  // with the other page kept as further evidence.
  // A finding whose page never came back is evidence of nothing: it is dropped
  // here and the page itself is named under "Pages not read in this scan".
  const every = everyFinding(report)
  const findings = every.findings.filter((finding) => {
    const page = finding.sourceUrl ? pageFor(report, finding.sourceUrl) : undefined
    return !page || readOutcome(page).read
  })
  const limits = every.limits
  const unreadUrls = new Set(report.pages.filter((page) => !readOutcome(page).read).map((page) => page.url))
  const plan = actionPlan(actions, findings, unreadUrls)
  const actionBands: { key: 'NOW' | 'NEXT' | 'LATER'; label: string; hint: string }[] = [
    { key: 'NOW', label: 'Now', hint: 'closes a high or critical finding' },
    { key: 'NEXT', label: 'Next', hint: 'closes a medium finding' },
    { key: 'LATER', label: 'Later', hint: 'the rest of the recorded steps' },
  ]
  const related = relatedFindings(findings)
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState<'all' | PriorityKey>('all')
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())
  const [allOpen, setAllOpen] = useState(false)
  const seeded = useRef(false)
  const askedPriority = nav?.filters.priority
  useEffect(() => {
    if (askedPriority === 'critical' || askedPriority === 'high') setPriority(askedPriority)
  }, [askedPriority])
  useEffect(() => {
    if (seeded.current || findings.length === 0) return
    seeded.current = true
    const order: PriorityKey[] = ['critical', 'high', 'medium', 'low', 'none']
    const top = [...findings].sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority))[0]
    setOpenIds(new Set([top.id]))
  }, [findings])
  const priorityOrder: PriorityKey[] = ['critical', 'high', 'medium', 'low', 'none']
  const byPriority = [...findings].sort(
    (a, b) => priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority),
  )
  const numbering = new Map(byPriority.map((finding, index) => [finding.id, index + 1]))
  const needle = query.trim().toLowerCase()
  const searched = needle
    ? byPriority.filter((finding) =>
        `${finding.title} ${finding.observed} ${finding.impact} ${finding.closes} ${finding.service}`.toLowerCase().includes(needle),
      )
    : byPriority
  const visible = priority === 'all' ? searched : searched.filter((finding) => finding.priority === priority)
  const priorityChips: { key: 'all' | PriorityKey; label: string; count: number }[] = [
    { key: 'all' as const, label: 'All', count: searched.length },
    ...priorityOrder
      .map((key) => ({
        key,
        label: key === 'none' ? 'No priority' : `${key[0].toUpperCase()}${key.slice(1)}`,
        count: searched.filter((finding) => finding.priority === key).length,
      }))
      .filter((chip) => chip.count > 0 && chip.key !== 'none'),
  ]
  const counts = scanCounts(report)
  const audienceSaid = Boolean(report.business.audience) && !/does not say/i.test(report.business.audience)
  const pagesRead = report.pages.length
    ? report.pages.map((page) => evidenceLabel(page.url)).join(', ')
    : 'no page could be read'
  // The three that cost the most, in the order a buyer would hit them: a
  // critical first, then what is costing a sale, then what is worth taking.
  const costRank: Record<string, number> = { critical: 0, 'needs-improvement': 1, opportunity: 2, good: 3, unknown: 4 }
  // The report's own action plan, in its own order. Falls back to the summary's
  // three moves when the plan is empty, never to an invented step.
  const moves = plan.length > 0 ? plan.slice(0, 3) : summary.top
  const costing = [...findings]
    .sort((a, b) => (costRank[a.status] ?? 5) - (costRank[b.status] ?? 5))
    .slice(0, 3)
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
          <p className="mt-1 max-w-[62rem] text-meta text-ink">{incompleteLine(report)}</p>
          {onRetry ? (
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
                Run the scan again
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* The same first screen on paper as on the glass: one overview, not two. */}
      {nav && section === 'overview' ? <div className="mt-4"><SectionOverview report={report} findings={findings} nav={nav} /></div> : null}
      <div className={nav ? 'hidden' : ''}>
      {/* Executive summary: the situation in half a minute. */}
      <Card>
        <CardHeader
          title="What this site does, and what it costs"
          description="Read from the site's own pages. Every line below points at the page it came from."
        />
        <CardBody className="space-y-6">
          <div>
            <p className="text-micro font-medium uppercase tracking-wide text-muted">What it does</p>
            <p className="mt-1 max-w-[62rem] text-body text-ink">
              {report.business.whatItIs || 'The home page does not say what the business does.'}
            </p>
          </div>

          <div>
            <p className="text-micro font-medium uppercase tracking-wide text-muted">Who it sells to</p>
            <p className="mt-1 max-w-[62rem] text-body text-ink">
              {audienceSaid
                ? report.business.audience
                : `The site does not say who it is for. The pages read looking for it were ${pagesRead}.`}
            </p>
          </div>

          <div>
            <p className="text-micro font-medium uppercase tracking-wide text-muted">The three things costing the most</p>
            {costing.length === 0 ? (
              <p className="mt-1 max-w-[62rem] text-body text-ink">Nothing on the pages read is costing this business a buyer.</p>
            ) : (
              <ol className="mt-2 space-y-4">
                {costing.map((finding) => (
                  <li key={finding.id}>
                    <p className="max-w-[62rem] text-body text-ink">{finding.title}.</p>
                    <p className="mt-1 max-w-[62rem] text-meta text-muted">
                      {finding.impact || finding.observed}
                    </p>
                    {finding.sourceUrl ? (
                      <p className="mt-1 text-micro text-muted">Read on {evidenceLabel(finding.sourceUrl)}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <p className="text-micro font-medium uppercase tracking-wide text-muted">What to do first, in this order</p>
            {moves.length === 0 ? (
              <p className="mt-1 text-body text-ink">Nothing here needs a decision first.</p>
            ) : (
              <ol className="mt-2 space-y-2">
                {moves.map((step) => (
                  <li key={`${step.order}-${step.text}`} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-micro font-medium text-accent-ink">
                      {step.order}
                    </span>
                    <span className="max-w-[58rem] text-body text-ink">{step.text}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <p className="text-micro font-medium uppercase tracking-wide text-muted">What was read</p>
            <p className="mt-1 max-w-[62rem] text-meta text-muted">
              {pagesRead}, on{' '}
              {new Date(report.fetchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
            </p>
          </div>

          {/* One quiet line at the bottom. Never the first thing on the page. */}
          <p className="text-micro text-muted">
            {counts.failing === 0
              ? 'Nothing the checks cover is broken on the pages read.'
              : `${counts.failing} ${counts.failing === 1 ? 'thing is' : 'things are'} broken on the ${report.pages.length} pages read${
                  counts.unknown > 0 ? `, and ${counts.unknown} could not be read at all` : ''
                }.`}
          </p>
        </CardBody>
      </Card>
      </div>
      </div>

      <div className={panel('findings')}>
      <Card>
        <CardHeader
          title="Findings"
          titleClassName="text-[23px] font-semibold leading-tight tracking-tight sm:text-[27px]"
          description="Every finding the scan recorded, the most costly first. Open one to read its evidence."
          action={
            <span className="text-micro text-muted">
              {findings.length} {findings.length === 1 ? 'finding' : 'findings'} ·{' '}
              {new Set(report.pages.filter((page) => readOutcome(page).read).map((page) => page.url.replace(/\/$/, ''))).size} pages read
            </span>
          }
        />
        <CardBody>
          {findings.length === 0 ? (
            <p className="text-body text-muted">No finding was recorded. That is not the same as a clean site.</p>
          ) : (
            <>
              <div className="mb-4 space-y-3 print:hidden">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search findings"
                    aria-label="Search findings"
                    className="min-h-10 w-full rounded-btn border border-line bg-white px-3 text-[14px] text-ink placeholder:text-muted sm:w-64"
                  />
                  <div className="flex flex-wrap gap-1">
                    {priorityChips.map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setPriority(chip.key)}
                        aria-pressed={priority === chip.key}
                        className={
                          priority === chip.key
                            ? 'min-h-9 rounded-btn bg-ink px-3 text-[12px] font-medium text-white'
                            : 'min-h-9 rounded-btn border border-line px-3 text-[12px] font-medium text-muted hover:text-ink'
                        }
                      >
                        {chip.label} {chip.count}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAllOpen((open) => !open)}
                    className="min-h-9 rounded-btn px-2 text-[12px] font-medium text-muted underline underline-offset-4 hover:text-ink"
                  >
                    {allOpen ? 'Collapse all' : 'Expand all'}
                  </button>
                </div>
                <p className="text-[12px] text-muted">
                  Showing {visible.length} of {findings.length}.
                </p>
              </div>
              {visible.length === 0 ? (
                <p className="text-body text-muted">No finding matches that search.</p>
              ) : (
                <div>
                  {visible.map((finding, index) => (
                    <FindingCard
                      key={finding.id}
                      finding={finding}
                      index={numbering.get(finding.id) ?? index + 1}
                      report={report}
                      related={related.get(finding.id) ?? []}
                      open={allOpen || openIds.has(finding.id)}
                      onToggle={() =>
                        setOpenIds((current) => {
                          const next = new Set(current)
                          if (next.has(finding.id)) next.delete(finding.id)
                          else next.add(finding.id)
                          return next
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>
      </div>

      <div className={panel('actions')}>
      <Card>
        <CardHeader
          title="What to do, in this order" titleClassName="text-[23px] font-semibold leading-tight tracking-tight sm:text-[27px]"
          description="Every recommendation the scan recorded, grouped by how much it costs to leave undone. No dates are set, because the scan records none."
          action={
            <span className="text-micro text-muted">
              {plan.length} {plan.length === 1 ? 'recommendation' : 'recommendations'}
            </span>
          }
        />
        <CardBody>
          {plan.length === 0 ? (
            <p className="text-body text-muted">No recommendation was recorded. That is not the same as nothing to do.</p>
          ) : (
            <div className="space-y-7">
              {actionBands.map(({ key, label, hint }) => {
                const steps = plan.filter((step) => step.band === key)
                if (steps.length === 0) return null
                return (
                  <section key={key}>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="text-section text-ink">{label}</h3>
                      <span className="text-micro text-muted">
                        {steps.length} {steps.length === 1 ? 'step' : 'steps'} · {hint}
                      </span>
                    </div>
                    <ol className="mt-3 space-y-3">
                      {steps.map((step) => (
                        <li key={`${step.order}-${step.text}`} className="rounded-card border border-line px-4 py-3 print:break-inside-avoid">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-micro font-medium text-accent-ink">
                              {plan.indexOf(step) + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-body font-medium text-ink">{step.text}</p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-muted">
                                {step.finding ? (
                                  <button
                                    type="button"
                                    onClick={() => nav?.open('findings', { finding: step.finding!.id })}
                                    className="max-w-full text-left underline decoration-line underline-offset-2 hover:text-ink"
                                  >
                                    Closes: {step.finding.title}
                                  </button>
                                ) : (
                                  <span>No finding is linked to this step.</span>
                                )}
                                {step.sourceUrl ? (
                                  <a
                                    href={step.sourceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="underline decoration-line underline-offset-2 hover:text-ink"
                                  >
                                    {evidenceLabel(step.sourceUrl)}
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                )
              })}
              <p className="text-micro text-muted">
                The steps follow the order the scan recorded, most costly first. Nothing here carries a date.
              </p>
            </div>
          )}
        </CardBody>
      </Card>
      </div>

      {limits.length > 0 ? (
        <div className={panel('findings')}>
        <Card>
          <CardHeader
            title="What this reading does not cover" titleClassName="text-[23px] font-semibold leading-tight tracking-tight sm:text-[27px]"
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
            title="Competitors" titleClassName="text-[23px] font-semibold leading-tight tracking-tight sm:text-[27px]"
            description="The same checks, run on businesses selling the same thing in the same country."
          />
          <CardBody>
            {report.competitors && report.competitors.length > 0 ? (
              <CompetitorTable report={report} competitors={report.competitors} />
            ) : (
              <>
                <p className="text-body text-ink">No comparable set for this report.</p>
                <p className="mt-2 max-w-[62rem] text-meta text-muted">
                  This tab is left empty on purpose. It is filled only with businesses that can be measured the same way
                  this site was, in the same country and the same currency, each row carrying the page it came from and the
                  date it was read. Nothing here is estimated or inferred.
                </p>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {nav && section === 'evidence' ? <div className="print:hidden"><EvidenceSources report={report} onlyRead={nav.filters.read === 'success'} />{nav.filters.read === 'success' ? <div className="mt-3"><Button variant="ghost" size="sm" onClick={() => nav.open('evidence')}>Show every attempted page</Button></div> : null}</div> : null}
      <div className={panel('method')}>
      <Card>
        <CardHeader
          title="How this was read" titleClassName="text-[23px] font-semibold leading-tight tracking-tight sm:text-[27px]"
          description="Every check, including the ones that passed, so the report can be argued with. A check is Yes, No, or Not measured, and each row names the page it was judged on."
        />
        <CardBody>
          <ul className="divide-y divide-line">
            {report.checks.map((check) => {
              // A check whose page never came back judged nothing, so it says so
              // instead of reporting the empty page as a fault.
              const page = check.evidenceUrl ? pageFor(report, check.evidenceUrl) : undefined
              const unread = page ? !readOutcome(page).read : false
              return (
                <li key={check.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="text-meta font-medium text-ink">{check.label}</p>
                    {unread ? <MatrixBadge state="unknown" /> : <MatrixBadge state={check.state} />}
                    <span className="text-micro text-muted">
                      {unread ? evidenceLabel(page!.url) : check.state === 'unknown' ? '' : evidenceLabel(page?.url ?? check.evidenceUrl ?? '')}
                    </span>
                  </div>
                  <p className="mt-1 max-w-[62rem] text-micro text-muted">
                    {unread ? 'The page was not read (see Limitations below).' : check.detail}
                  </p>
                  {check.evidenceUrl ? (
                    <a
                      href={check.evidenceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-micro text-muted underline decoration-line underline-offset-2 hover:text-ink"
                    >
                      {evidenceLabel(check.evidenceUrl)}
                    </a>
                  ) : null}
                </li>
              )
            })}
          </ul>

          <details className="mt-5 rounded-card border border-line bg-canvas px-4 py-3 print:break-inside-avoid" open>
            <summary className="cursor-pointer text-meta font-medium text-ink">
              Limitations, and the pages that could not be accessed
            </summary>
            <div className="mt-2 space-y-3">
              <p className="max-w-[62rem] text-micro text-muted">
                {notReadPages(report).length > 0
                  ? `${notReadPages(report).length} of the ${report.pages.length} pages this scan tried were not read. They are neither healthy nor evidence of a problem: what the report says about them is missing, not passed.`
                  : `All ${report.pages.length} pages this scan tried came back, so nothing here is unread.`}
              </p>
              {notReadPages(report).length > 0 ? (
                <ul className="space-y-1">
                  {notReadPages(report).map((page) => (
                    <li key={page.url} className="text-micro text-muted">
                      <a href={page.url} target="_blank" rel="noreferrer" className="hover:text-ink">
                        {evidenceLabel(page.url)}
                      </a>{' '}
                      · {readOutcome(page).line}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div>
                <p className="text-micro font-medium text-ink">Pages read</p>
                <ul className="mt-1 space-y-1">
                  {report.pages.map((page) => (
                    <li key={page.url} className="text-micro text-muted">
                      <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink">
                        {evidenceLabel(page.url)} <ExternalLink size={11} aria-hidden />
                      </a>
                      {' · '}
                      {readOutcome(page).line}
                      {page.prices.length > 0 ? ` · ${page.prices.length} prices` : ''}
                      {page.screenshotUrl ? '' : ' · screenshot did not render'}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </CardBody>
      </Card>
      </div>
    </div>
  )
}
