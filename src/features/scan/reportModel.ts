import type { ScanCheck, ScanReport } from '@/domain/scan'

/**
 * The report as the page reads it.
 *
 * The scanner answers in sentences, with the priority, the impact and the fix
 * written inside those sentences. This module only splits them apart for
 * display: it never adds a claim the report did not make, and anything the
 * report left out stays empty.
 */

export type StatusKey = 'critical' | 'needs-improvement' | 'good' | 'opportunity' | 'unknown'

export type PriorityKey = 'critical' | 'high' | 'medium' | 'low' | 'none'

export interface Finding {
  id: string
  /** The finding's own opening sentence, shortened at a word boundary. */
  title: string
  observed: string
  impact: string
  closes: string
  service: string
  priority: PriorityKey
  status: StatusKey
  sourceUrl: string | null
  quote: string
  /** True when the item is a limit of this reading, not a fact about the business. */
  limit: boolean
}

const LIMIT = /not captured in this version|is not captured|cannot be verified from this scan|not verified in this scan/i

function clean(text: string | undefined | null): string {
  return String(text ?? '').replace(/\s+/g, ' ').trim()
}

function take(text: string, marker: RegExp): { head: string; rest: string } {
  const match = marker.exec(text)
  if (!match) return { head: text, rest: '' }
  return { head: text.slice(0, match.index).trim(), rest: text.slice(match.index + match[0].length).trim() }
}

function stripLabels(text: string): string {
  return clean(
    text
      .replace(/^(problem|impact|solution|observation)\s*:\s*/i, '')
      .replace(/\b(priority|service)\s*:\s*[^.]*\.?$/i, '')
      .trim(),
  )
}

function readPriority(text: string): PriorityKey {
  const match = /priority\s*:\s*(critical|high|medium|low)/i.exec(text)
  if (!match) return 'none'
  return match[1].toLowerCase() as PriorityKey
}

function readService(text: string): string {
  const match = /service\s*:\s*([^.]+)\.?/i.exec(text)
  return match ? clean(match[1]) : ''
}

/** The opening sentence, cut at a word boundary so a title stays a title. */
function titleFrom(text: string, max = 96): string {
  const first = clean(text).split(/(?<=[.!?])\s/)[0] ?? ''
  const base = first.replace(/[.!?]+$/, '')
  if (base.length <= max) return base
  const cut = base.slice(0, max)
  const at = cut.lastIndexOf(' ')
  return `${cut.slice(0, at > 40 ? at : max)}…`
}

/** One gap, with its parts split out of the sentences the scanner wrote. */
export function readGap(gap: { gap: string; closes: string; sourceUrl: string | null; quote: string }, index: number): Finding {
  const raw = clean(gap.gap)
  const priority = readPriority(raw)
  const withoutPriority = raw.replace(/\bpriority\s*:\s*(critical|high|medium|low)\.?/i, '').trim()
  const { head: observedPart, rest: afterImpact } = take(withoutPriority, /\bimpact\s*:/i)
  const observed = stripLabels(observedPart)
  const impact = stripLabels(afterImpact)

  const closesRaw = clean(gap.closes)
  const service = readService(closesRaw)
  const closes = stripLabels(closesRaw.replace(/\bservice\s*:\s*[^.]+\.?/i, ''))

  return {
    id: `gap-${index + 1}`,
    title: titleFrom(observed),
    observed,
    impact,
    closes,
    service,
    priority,
    status: priority === 'critical' ? 'critical' : priority === 'low' ? 'opportunity' : 'needs-improvement',
    sourceUrl: gap.sourceUrl,
    quote: gap.quote,
    limit: LIMIT.test(raw) || LIMIT.test(closesRaw),
  }
}

/** One point from the walk through the site, same split. */
export function readBuyerPoint(
  point: { text: string; sourceUrl: string | null; quote: string },
  index: number,
): Finding {
  const raw = clean(point.text)
  const priority = readPriority(raw)
  const withoutPriority = raw.replace(/\bpriority\s*:\s*(critical|high|medium|low)\.?/i, '').trim()
  const { head: observedPart, rest: afterImpact } = take(withoutPriority, /\bimpact\s*:/i)
  const observed = stripLabels(observedPart)
  return {
    id: `buyer-${index + 1}`,
    title: titleFrom(observed),
    observed,
    impact: stripLabels(afterImpact),
    closes: '',
    service: '',
    priority,
    status:
      priority === 'critical' ? 'critical' : priority === 'high' ? 'needs-improvement' : 'opportunity',
    sourceUrl: point.sourceUrl,
    quote: point.quote,
    limit: LIMIT.test(raw),
  }
}

export interface ActionStep {
  order: number
  band: 'NOW' | 'NEXT' | 'LATER' | ''
  text: string
  sourceUrl: string | null
  status: StatusKey
}

export function readActions(report: ScanReport): ActionStep[] {
  return report.actions.map((action) => {
    const raw = clean(action.text)
    const band = (/^(NOW|NEXT|LATER)\b/i.exec(raw)?.[1].toUpperCase() ?? '') as ActionStep['band']
    // The expertise already shows as a chip on the finding, so the step itself
    // does not repeat "(Service: ...)".
    const text = (band ? raw.replace(/^(NOW|NEXT|LATER)\s*[:\-]\s*/i, '') : raw)
      .replace(/\s*\(service\s*:[^)]*\)\.?/gi, '')
      .replace(/\s*service\s*:\s*[^.]+\.?$/i, '')
      .trim()
    return {
      order: action.order,
      band,
      text,
      sourceUrl: action.sourceUrl,
      status: band === 'NOW' ? 'critical' : band === 'NEXT' ? 'needs-improvement' : 'opportunity',
    }
  })
}

export const checkStatus: Record<ScanCheck['state'], StatusKey> = {
  pass: 'good',
  fail: 'needs-improvement',
  unknown: 'unknown',
}

export interface ReportSummary {
  critical: number
  improvements: number
  positive: number
  opportunities: number
  unknownChecks: number
  top: ActionStep[]
}

/** Counts for the opening summary, all read from the report itself. */
export function summarise(report: ScanReport): ReportSummary {
  const gaps = report.gaps.map(readGap)
  const buyer = report.buyerView.map(readBuyerPoint)
  const actions = readActions(report)
  const findings = [...gaps, ...buyer].filter((finding) => !finding.limit)
  return {
    critical: findings.filter((finding) => finding.status === 'critical').length,
    improvements: findings.filter((finding) => finding.status === 'needs-improvement').length,
    positive: report.checks.filter((check) => check.state === 'pass').length,
    opportunities: findings.filter((finding) => finding.status === 'opportunity').length,
    unknownChecks: report.checks.filter((check) => check.state === 'unknown').length,
    top: actions.filter((action) => action.band === 'NOW').slice(0, 3),
  }
}

/** Which items are a limit of this reading rather than a fact about the business. */
export function splitLimits(report: ScanReport): { findings: Finding[]; limits: Finding[] } {
  const all = [...report.buyerView.map(readBuyerPoint), ...report.gaps.map(readGap)]
  return {
    findings: all.filter((finding) => !finding.limit),
    limits: all.filter((finding) => finding.limit),
  }
}

/**
 * Screenshots repeat because findings cite the same page. The page shows each
 * render once and points later findings back to it.
 */
export function uniqueScreenshots(report: ScanReport): Map<string, number> {
  const seen = new Map<string, number>()
  const all = [...report.buyerView, ...report.gaps]
  all.forEach((item, index) => {
    const url = item.sourceUrl
    if (!url) return
    if (!seen.has(url)) seen.set(url, index + 1)
  })
  return seen
}
