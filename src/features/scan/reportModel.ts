import type { ScanCheck, ScanEvidenceType, ScanFindingRecord, ScanReport } from '@/domain/scan'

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
  /** How the evidence behind it was classified, when the scan recorded a finding. */
  evidenceType?: ScanEvidenceType
  /** Other pages that show the same defect, when two findings were merged into one. */
  alsoSeenAt?: string[]
}

const LIMIT = /not captured in this version|is not captured|cannot be verified from this scan|not verified in this scan/i

/**
 * One finding as a record, shown the way the page shows a finding.
 *
 * When the scan carries records, these are the findings: each one already has a
 * category, an effort, an expected impact and the page it was argued from, so the
 * page does not have to split sentences to recover them. A record whose evidence
 * is a missing-information reference carries no quote, and says so on the card.
 */
export function findingFromRecord(record: ScanFindingRecord, index: number): Finding {
  const priority = record.priority
  return {
    id: record.id || `record-${index + 1}`,
    title: record.title,
    observed: record.problem,
    impact: record.impact,
    closes: record.recommendation,
    service: record.service,
    priority,
    status: priority === 'critical' ? 'critical' : priority === 'high' ? 'needs-improvement' : 'opportunity',
    sourceUrl: record.evidence[0]?.url ?? null,
    quote: record.evidence.find((ref) => ref.quote)?.quote ?? '',
    limit: false,
    evidenceType: record.evidence[0]?.evidenceType,
  }
}

/** The recorded findings, or null when this scan was stored before records existed. */
export function recordedFindings(report: ScanReport): Finding[] | null {
  const records = report.structured?.findings
  if (!records || records.length === 0) return null
  return records.map(findingFromRecord)
}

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

const STOP = new Set(
  'the a an and or of to in on for with is are was were it its this that these those no not be been by as at from so but you your they their has have had do does did which what when where who how than then there here we our us i me my can will would should could if because about into over under more most some any all one two'.split(
    ' ',
  ),
)

function contentWords(text: string): Set<string> {
  const out = new Set<string>()
  for (const word of text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) {
    if (word.length > 2 && !STOP.has(word)) out.add(word)
  }
  return out
}

/**
 * Two findings that describe the same defect read as padding to a client, so
 * the report keeps one. Merging is deliberately conservative: the two must
 * share most of their words, and the survivor keeps the other's evidence, fix
 * and expertise rather than losing them.
 */
export function mergeDuplicates(findings: Finding[]): Finding[] {
  const kept: { finding: Finding; words: Set<string> }[] = []
  for (const finding of findings) {
    const words = contentWords(`${finding.observed} ${finding.impact}`)
    const match = kept.find((entry) => {
      if (entry.words.size === 0 || words.size === 0) return false
      let shared = 0
      for (const word of words) if (entry.words.has(word)) shared += 1
      return shared >= 5 && shared / Math.min(entry.words.size, words.size) >= 0.65
    })
    if (!match) {
      kept.push({ finding, words })
      continue
    }
    const survivor = match.finding
    const alsoSeenAt = new Set(survivor.alsoSeenAt ?? [])
    if (finding.sourceUrl && finding.sourceUrl !== survivor.sourceUrl) alsoSeenAt.add(finding.sourceUrl)
    for (const url of finding.alsoSeenAt ?? []) if (url !== survivor.sourceUrl) alsoSeenAt.add(url)
    const longer = finding.observed.length > survivor.observed.length
    const merged: Finding = {
      ...survivor,
      title: longer ? finding.title : survivor.title,
      observed: longer ? finding.observed : survivor.observed,
      impact: survivor.impact.length >= finding.impact.length ? survivor.impact : finding.impact,
      closes: survivor.closes || finding.closes,
      service: survivor.service || finding.service,
      priority: survivor.priority === 'critical' || finding.priority === 'critical' ? 'critical' : survivor.priority,
      status: survivor.status === 'critical' || finding.status === 'critical' ? 'critical' : survivor.status,
      alsoSeenAt: alsoSeenAt.size > 0 ? [...alsoSeenAt] : undefined,
    }
    match.finding = merged
    for (const word of words) match.words.add(word)
  }
  return kept.map((entry) => entry.finding)
}

/**
 * Every finding the report recorded, with nothing removed. The overlap rule is
 * a helper that points one finding at the evidence of a near-identical one; it
 * never deletes a finding that may be a separate problem.
 */
export function everyFinding(report: ScanReport): { findings: Finding[]; limits: Finding[] } {
  const recorded = recordedFindings(report)
  if (recorded) return { findings: mergeDuplicates(recorded), limits: [] }
  const all = [...report.buyerView.map(readBuyerPoint), ...report.gaps.map(readGap)]
  // A finding has to name a problem and a fix. An entry that only repeats what a
  // page says is an observation, and it is not counted as a finding.
  const real = all.filter((finding) => !finding.limit && finding.closes.trim().length > 0)
  return { findings: real, limits: all.filter((finding) => finding.limit) }
}

/** Near-identical findings, so each can name the other's evidence and stay its own finding. */
export function relatedFindings(findings: Finding[]): Map<string, Finding[]> {
  const words = findings.map((finding) => contentWords(`${finding.observed} ${finding.impact}`))
  const related = new Map<string, Finding[]>()
  findings.forEach((finding, index) => {
    const own = words[index]
    const others = findings.filter((other, otherIndex) => {
      if (otherIndex === index || other.id === finding.id) return false
      const theirs = words[otherIndex]
      if (own.size === 0 || theirs.size === 0) return false
      let shared = 0
      for (const word of own) if (theirs.has(word)) shared += 1
      return shared >= 5 && shared / Math.min(own.size, theirs.size) >= 0.65
    })
    if (others.length > 0) related.set(finding.id, others)
  })
  return related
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
  const recorded = recordedFindings(report)
  const findings = recorded ?? mergeDuplicates([...buyer, ...gaps].filter((finding) => !finding.limit))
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
  const recorded = recordedFindings(report)
  if (recorded) return { findings: mergeDuplicates(recorded), limits: [] }
  const all = [...report.buyerView.map(readBuyerPoint), ...report.gaps.map(readGap)]
  return {
    findings: mergeDuplicates(all.filter((finding) => !finding.limit)),
    limits: all.filter((finding) => finding.limit),
  }
}

/**
 * Screenshots repeat because findings cite the same page. The page shows each
 * render once and points later findings back to it.
 */
export function uniqueScreenshots(items: { sourceUrl: string | null }[]): Map<string, number> {
  const seen = new Map<string, number>()
  items.forEach((item, index) => {
    const url = item.sourceUrl
    if (!url) return
    if (!seen.has(url)) seen.set(url, index + 1)
  })
  return seen
}

export interface PlannedAction {
  order: number
  band: 'NOW' | 'NEXT' | 'LATER'
  text: string
  sourceUrl: string | null
  /** The finding this step closes, when the scan recorded one. */
  finding: Finding | null
}

/**
 * The plan, in three bands. A step's band comes from the saved priority of the
 * finding it closes, never from a date: the scan records none, so none is shown.
 * A step whose finding was dropped because its page was never read is dropped
 * with it, so the plan cannot promise a fix for something unread.
 */
export function actionPlan(actions: ActionStep[], findings: Finding[], unread: Set<string>): PlannedAction[] {
  const byCloses = new Map<string, Finding>()
  for (const finding of findings) {
    const key = clean(finding.closes).toLowerCase()
    if (key && !byCloses.has(key)) byCloses.set(key, finding)
  }
  const planned: PlannedAction[] = []
  for (const action of actions) {
    const finding = byCloses.get(clean(action.text).toLowerCase()) ?? null
    if (!finding && action.sourceUrl && unread.has(action.sourceUrl)) continue
    const band: PlannedAction['band'] = finding
      ? finding.priority === 'critical' || finding.priority === 'high'
        ? 'NOW'
        : finding.priority === 'medium'
          ? 'NEXT'
          : 'LATER'
      : action.band || 'LATER'
    planned.push({ order: action.order, band, text: action.text, sourceUrl: action.sourceUrl, finding })
  }
  return planned
}
