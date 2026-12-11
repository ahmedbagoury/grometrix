import { screenshotFor, type ScanCheck, type ScanGap, type ScanReport } from '@/domain/scan'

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

/**
 * What a finding can put on the page to prove it. A structural problem has no
 * sentence to quote: the page opens without a heading, so there is nothing to
 * quote and the measurement is the evidence instead. A finding carries every
 * kind it has, and the card shows all of them.
 */
export type EvidenceKind = 'quote' | 'measured' | 'render' | 'checked_absent'

/**
 * What a finding that asserts an absence can show: the address it asked for, what
 * came back, and when. A "no sitemap" cannot quote a page that does not exist, so
 * the request itself is the evidence.
 */
export interface AbsenceEvidence {
  url: string
  /** The HTTP status, or the engine's own words for what came back. */
  result: string
  /** When the pass made the request. */
  at: string
}

export interface FindingEvidence {
  /** Every kind of evidence this finding can show, in the order the card shows it. */
  kinds: EvidenceKind[]
  /** A sentence read off the page, when the scan recorded one. */
  quote: string
  /** A value counted on the page by a check, when one measured it. */
  measured: string
  /** The check that measured it, in the engine's own words. */
  measuredBy: string
  /** A real render of the page, when the scan kept one. */
  renderUrl: string | null
  /** The request behind an absence claim, when the finding asserts one. */
  absent: AbsenceEvidence | null
}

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
  evidence: FindingEvidence
  /** The repeatable sentence under the title. */
  sentence?: string
  /** What the customer does, when the writer separated it from the business cost. */
  customer: string
  /** What that costs the business. */
  business: string
  /** The section this finding belongs to, and what that section proves. */
  section: string
  sectionVerdict: string
  governance: string
  /** True when the item is a limit of this reading, not a fact about the business. */
  limit: boolean
  /** Other pages that show the same defect, when two findings were merged into one. */
  alsoSeenAt?: string[]
  /** True when the finding claims something is not there, rather than quoting it. */
  assertsAbsence: boolean
}

function evidenceOf(
  quote: string,
  measured: string,
  measuredBy: string,
  renderUrl: string | null,
  absent: AbsenceEvidence | null = null,
): FindingEvidence {
  const kinds: EvidenceKind[] = []
  if (quote.trim()) kinds.push('quote')
  if (measured.trim()) kinds.push('measured')
  if (renderUrl) kinds.push('render')
  if (absent && absent.url) kinds.push('checked_absent')
  return { kinds, quote: quote.trim(), measured: measured.trim(), measuredBy, renderUrl, absent }
}

/** The evidence two merged findings carry, keeping every kind either one had. */
function mergeEvidence(a: FindingEvidence, b: FindingEvidence): FindingEvidence {
  return evidenceOf(
    a.quote || b.quote,
    a.measured || b.measured,
    a.measuredBy || b.measuredBy,
    a.renderUrl || b.renderUrl,
    a.absent ?? b.absent,
  )
}

/**
 * The checks whose failure means the thing is not there. A finding from one of
 * these has nothing to quote, so its evidence is the request that looked.
 */
export const ABSENCE_CHECKS = new Set([
  'reachable',
  'sitemap',
  'robots',
  'description',
  'title',
  'headline',
  'contact',
  'terms',
  'menu',
  'order',
  'prices',
])

/**
 * The checks that ask for an artifact at its own address, so a 404 is the answer:
 * no sitemap, no robots file, no page at all. Only these can carry checked_absent
 * evidence. A "no title tag" from a page that never answered is not that claim.
 */
export const ARTIFACT_CHECKS = new Set(['sitemap', 'robots', 'reachable'])

/** Words a written finding uses when it is claiming something is missing. */
export const ABSENCE_WORDS = /\b(no|none|not found|missing|absent|without|cannot be found|could not be found)\b/i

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
export function readGap(
  gap: ScanGap,
  index: number,
  /** The check that measured the same page, when one did. Its count is the evidence. */
  check?: ScanCheck | null,
  renderUrl: string | null = null,
  absent: AbsenceEvidence | null = null,
): Finding {
  const raw = clean(gap.gap)
  // The writer sets the severity; the text is the fallback.
  const priority = (gap.severity as PriorityKey | undefined) ?? readPriority(raw)
  const withoutPriority = raw.replace(/\bpriority\s*:\s*(critical|high|medium|low)\.?/i, '').trim()
  const { head: observedPart, rest: afterImpact } = take(withoutPriority, /\bimpact\s*:/i)
  const observed = stripLabels(observedPart)
  const impact = stripLabels(afterImpact)

  const closesRaw = clean(gap.closes)
  const service = readService(closesRaw)
  const closes = stripLabels(closesRaw.replace(/\bservice\s*:\s*[^.]+\.?/i, ''))

  return {
    id: `gap-${index + 1}`,
    // The writer's argument is the card's title when it supplied one: a title is a
    // claim, and the measurement belongs under it, not in it.
    title: (gap.title ?? '').trim() || titleFrom(observed),
    sentence: gap.sentence ?? '',
    customer: clean(gap.customer ?? ''),
    business: clean(gap.business ?? ''),
    section: clean(gap.section ?? ''),
    sectionVerdict: clean(gap.sectionVerdict ?? ''),
    governance: clean(gap.governance ?? ''),
    observed,
    impact,
    closes,
    service,
    priority,
    status: priority === 'critical' ? 'critical' : priority === 'low' ? 'opportunity' : 'needs-improvement',
    sourceUrl: gap.sourceUrl,
    quote: gap.quote,
    evidence: evidenceOf(gap.quote ?? '', check?.detail ?? '', check?.label ?? '', renderUrl, absent),
    limit: LIMIT.test(raw) || LIMIT.test(closesRaw),
    assertsAbsence: Boolean(absent) || ABSENCE_WORDS.test(raw),
  }
}

/**
 * A check that failed, as a finding in its own right.
 *
 * The measured value is the check's own detail, copied and not recomputed, and
 * the fix is the check's own line. Nothing is added that the scan did not read.
 */
export function readCheck(
  check: ScanCheck,
  index: number,
  renderUrl: string | null = null,
  absent: AbsenceEvidence | null = null,
): Finding {
  const observed = clean(check.detail) || clean(check.label)
  return {
    id: `check-${check.id || index + 1}`,
    title: titleFrom(observed),
    sentence: '',
    customer: '',
    business: '',
    section: '',
    sectionVerdict: '',
    governance: '',
    observed,
    impact: '',
    closes: clean(check.closes),
    service: '',
    priority: 'none',
    status: 'needs-improvement',
    sourceUrl: check.evidenceUrl,
    quote: '',
    evidence: evidenceOf('', observed, clean(check.label), renderUrl, absent),
    limit: false,
    assertsAbsence: ABSENCE_CHECKS.has(check.id),
  }
}

/**
 * The words a gap uses when it is talking about a given check. The check ids are
 * the engine's own closed set, so this is a lookup rather than a guess.
 */
export const CHECK_TOPICS: Record<string, RegExp> = {
  reachable: /\b(unreachable|did not answer|does not answer|could not be reached)\b/i,
  title: /\b(page title|title tag|document title)\b/i,
  description: /\b(meta description|search description|description tag)\b/i,
  headline: /\b(h1|headline|headings?)\b/i,
  staging: /\b(staging|noindex|test build)\b/i,
  contact: /\bcontact\b/i,
  terms: /\b(terms|privacy|allergens?)\b/i,
  menu: /\bmenu\b/i,
  order: /\b(order|ordering|booking|checkout|basket)\b/i,
  prices: /\bpric/i,
  alt: /\balt\b/i,
  sitemap: /\bsitemap\b/i,
  robots: /\brobots\b/i,
}

/** The failing check a gap is already talking about, when there is one. */
export function checkBehind(
  gap: { gap: string; sourceUrl: string | null },
  checks: ScanCheck[],
): ScanCheck | null {
  for (const check of checks) {
    if (check.state !== 'fail') continue
    if (check.evidenceUrl && gap.sourceUrl && check.evidenceUrl !== gap.sourceUrl) continue
    const topic = CHECK_TOPICS[check.id]
    if (topic && topic.test(gap.gap)) return check
  }
  return null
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
    sentence: '',
    customer: '',
    business: '',
    section: '',
    sectionVerdict: '',
    governance: '',
    observed,
    impact: stripLabels(afterImpact),
    closes: '',
    service: '',
    priority,
    status:
      priority === 'critical' ? 'critical' : priority === 'high' ? 'needs-improvement' : 'opportunity',
    sourceUrl: point.sourceUrl,
    quote: point.quote,
    evidence: evidenceOf(point.quote ?? '', '', '', null),
    limit: LIMIT.test(raw),
    assertsAbsence: ABSENCE_WORDS.test(raw),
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
      // An absence claim survives a merge only when both sides made one: otherwise
      // the merged card would argue a positive point from a request that came back empty.
      evidence:
        survivor.assertsAbsence && finding.assertsAbsence
          ? mergeEvidence(survivor.evidence, finding.evidence)
          : evidenceOf(
              survivor.evidence.quote || finding.evidence.quote,
              survivor.evidence.measured || finding.evidence.measured,
              survivor.evidence.measuredBy || finding.evidence.measuredBy,
              survivor.evidence.renderUrl || finding.evidence.renderUrl,
            ),
      assertsAbsence: survivor.assertsAbsence && finding.assertsAbsence,
    }
    match.finding = merged
    for (const word of words) match.words.add(word)
  }
  return kept.map((entry) => entry.finding)
}

/**
 * The request behind a failing check that says something is not there.
 *
 * Only a check the engine actually ran can supply this: the address it asked for,
 * the status or the engine's own words for the answer, and when the pass ran. When
 * that address answered 200 there is a page to quote instead, so nothing is
 * recorded here.
 */
export function absenceFor(report: ScanReport, check: ScanCheck): AbsenceEvidence | null {
  if (!check.evidenceUrl) return null
  if (!ARTIFACT_CHECKS.has(check.id)) return null
  const trim = (value: string) => value.replace(/\/$/, '')
  const page = report.pages.find((entry) => trim(entry.url) === trim(check.evidenceUrl as string))
  if (page && page.status === 200) return null
  const found = /\b([1-5]\d{2})\b/.exec(clean(check.detail))
  const status = page?.status ?? (found ? found[1] : null)
  return {
    url: check.evidenceUrl,
    result: status ? String(status) : clean(check.detail) || 'no answer recorded',
    at: report.fetchedAt,
  }
}

/**
 * Every finding the report recorded, with nothing removed.
 *
 * A finding is kept when it can carry evidence: a sentence quoted from the page,
 * a value a check measured on it, or a render of it. A failing check is never
 * dropped for want of a quote: when no gap talks about it, the check becomes a
 * finding and its measurement is the evidence. Anything that still cannot be
 * evidenced is not deleted either: it is listed as a limit of the pass.
 */
export function everyFinding(report: ScanReport): { findings: Finding[]; limits: Finding[] } {
  const failing = (report.checks ?? []).filter((check) => check.state === 'fail')
  const claimed = new Set<string>()

  const fromGaps = (report.gaps ?? []).map((gap, index) => {
    const check = checkBehind(gap, failing)
    if (check) claimed.add(check.id)
    const absent = check ? absenceFor(report, check) : null
    return readGap(gap, index, check, screenshotFor(report, gap.sourceUrl), absent)
  })

  const fromChecks = failing
    .filter((check) => !claimed.has(check.id))
    .map((check, index) => readCheck(check, index, screenshotFor(report, check.evidenceUrl), absenceFor(report, check)))

  const all = [...fromGaps, ...fromChecks]
  const evidenced = all.filter((finding) => !finding.limit && finding.evidence.kinds.length > 0)
  const limits = all.filter((finding) => finding.limit || finding.evidence.kinds.length === 0)
  return { findings: mergeDuplicates(evidenced), limits }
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

/**
 * What a cell says about a check, in the answer rather than as a yes/no question.
 * Keyed by the engine's own check ids; anything unrecognised falls back to the
 * plain state.
 */
export const CHECK_ANSWERS: Record<string, { pass: string; fail: string }> = {
  reachable: { pass: 'Answered', fail: 'No answer' },
  title: { pass: 'Title present', fail: 'No title' },
  description: { pass: 'Description present', fail: 'No description' },
  headline: { pass: 'Heading present', fail: 'No heading' },
  staging: { pass: 'Live site', fail: 'Staging build' },
  contact: { pass: 'Contact route', fail: 'No contact route' },
  terms: { pass: 'Terms published', fail: 'No terms' },
  menu: { pass: 'Menu readable', fail: 'No readable menu' },
  order: { pass: 'Order route', fail: 'No order route' },
  prices: { pass: 'Prices shown', fail: 'No prices' },
  alt: { pass: 'Images described', fail: 'Images undescribed' },
  sitemap: { pass: 'Sitemap found', fail: 'No sitemap' },
  robots: { pass: 'Robots rules', fail: 'No robots rules' },
}

export function checkAnswer(id: string, state: ScanCheck['state']): string {
  if (state === 'unknown') return 'Not read'
  const words = CHECK_ANSWERS[id]
  if (!words) return state === 'pass' ? 'Met' : 'Not met'
  return state === 'pass' ? words.pass : words.fail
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
  const { findings } = everyFinding(report)
  const actions = readActions(report)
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
  return everyFinding(report)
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
