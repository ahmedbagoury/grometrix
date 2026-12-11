import { BRAND_LINE, pageFor, type ScanCheck, type ScanPage, type ScanReport } from '@/domain/scan'
import { CHECK_TOPICS, type Finding } from './reportModel'

/**
 * The gate: every report has to pass these assertions before a single line of it
 * is shown, to the consultant or behind a client link.
 *
 * The failures they catch are the ones that make a report lie about a site in
 * front of the person who owns it: a finding argued from a page that never
 * answered, a count that disagrees with the run, a card with nothing to show, a
 * report with no author, a "not found" that was never actually looked for.
 *
 * An assertion that fails does not warn. The report is replaced by the list of
 * what failed, so nothing unverified can be read or shared.
 */

export interface ReportFacts {
  pagesTotal: number
  pagesRead: number
  pagesUnread: number
  checks: number
  passed: number
  failed: number
  unknown: number
  findings: number
  withQuote: number
  withMeasured: number
  withRender: number
  competitors: number
  competitorsRead: number
  words: number
  pagesRendered: number
}

/** A page counts as read only when it answered 200. Everything else is not read. */
export function pageWasRead(page: ScanPage): boolean {
  return page.status === 200
}

export function reportFacts(report: ScanReport, findings: Finding[]): ReportFacts {
  const checks = report.checks ?? []
  const competitors = report.competitors ?? []
  return {
    pagesTotal: report.pages.length,
    pagesRead: report.pages.filter(pageWasRead).length,
    pagesUnread: report.pages.filter((page) => !pageWasRead(page)).length,
    checks: checks.length,
    passed: checks.filter((check) => check.state === 'pass').length,
    failed: checks.filter((check) => check.state === 'fail').length,
    unknown: checks.filter((check) => check.state === 'unknown').length,
    findings: findings.length,
    withQuote: findings.filter((finding) => finding.evidence.kinds.includes('quote')).length,
    withMeasured: findings.filter((finding) => finding.evidence.kinds.includes('measured')).length,
    withRender: findings.filter((finding) => finding.evidence.kinds.includes('render')).length,
    competitors: competitors.length,
    competitorsRead: competitors.filter((row) => row.reached).length,
    words: report.pages.reduce((total, page) => total + (page.words || 0), 0),
    pagesRendered: report.pages.filter((page) => Boolean(page.screenshotUrl)).length,
  }
}

/** Every number a sentence in the report is allowed to state. */
function allowedNumbers(facts: ReportFacts): Set<number> {
  return new Set(Object.values(facts).map((value) => Number(value)))
}

export function numbersIn(text: string): number[] {
  return (text.match(/\d+/g) ?? []).map((value) => Number(value))
}

/**
 * Every generated sentence that states a count. They are built here, from the
 * run's own numbers, and the renderer prints these strings and nothing else.
 */
export interface ReportCopy {
  counts: string
  checks: string
  evidence: string
  comparison: string
  limits: string
  unread: string
  language: string
  structure: string
  renders: string
  scope: string
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

export function reportCopy(facts: ReportFacts): ReportCopy {
  const unread = facts.pagesUnread
  return {
    counts: `${facts.pagesRead} ${plural(facts.pagesRead, 'page', 'pages')} read, ${facts.findings} ${plural(facts.findings, 'finding', 'findings')}`,
    checks:
      `${facts.checks} checks ran: ${facts.passed} passed, ${facts.failed} failed, ${facts.unknown} could not be read.` +
      (unread > 0
        ? ` ${unread} of ${facts.pagesTotal} pages did not answer, so nothing is claimed from them.`
        : ` All ${facts.pagesTotal} pages answered.`),
    evidence:
      facts.findings === 0
        ? 'No finding could carry evidence in this pass.'
        : `${facts.findings} ${plural(facts.findings, 'finding carries', 'findings carry')} evidence: ` +
          `${facts.withQuote} quoted from the page, ${facts.withMeasured} measured on it, ${facts.withRender} with a render of it.`,
    comparison:
      facts.competitors === 0
        ? 'No comparator was read in this pass.'
        : facts.competitorsRead === facts.competitors
          ? `All ${facts.competitors} ${plural(facts.competitors, 'comparator answered', 'comparators answered')} and were read with the same checks.`
          : `${facts.competitorsRead} of ${facts.competitors} comparators answered and were read with the same checks; the rest did not answer and are marked not read.`,
    limits:
      facts.findings === 0
        ? 'The scan produced no item it could put evidence behind.'
        : 'Every item the scan could not evidence is listed here rather than dropped.',
    unread:
      unread === 0
        ? 'Every page in this pass answered.'
        : `${unread} ${plural(unread, 'page', 'pages')} did not answer and ${plural(unread, 'is', 'are')} shown as not read, with the reason.`,
    language: `${facts.pagesRead} ${plural(facts.pagesRead, 'page', 'pages')} read, ${facts.words} words in total.`,
    structure: `Counted on ${facts.pagesRead} ${plural(facts.pagesRead, 'page', 'pages')}.`,
    renders: `${facts.pagesRendered} of ${facts.pagesTotal} pages returned a render of themselves.`,
    scope:
      `${facts.pagesRead} ${plural(facts.pagesRead, 'page', 'pages')} read, ` +
      `${facts.pagesUnread} not read, ` +
      `${facts.competitorsRead} ${plural(facts.competitorsRead, 'competitor', 'competitors')} read.`,
  }
}

export interface AuthorBlockData {
  /** The line the report is signed with. */
  name: string
  /** One line on what he does. */
  what: string
  /** The one route a client uses to reach him. */
  contact: string
  contactLabel: string
}

/**
 * His business number, and the only number that may be printed on a client
 * report. Source: /memory/entities/people/moustafa-ghazi.md, business_whatsapp,
 * confirmed by him on 8 December ("this is the business number"). It is not the
 * number he uses to talk to Instinct. A test pins these digits, so changing them
 * forces a check against that record.
 */
export const BUSINESS_WHATSAPP = '201080576854'

export const AUTHOR: AuthorBlockData = {
  name: BRAND_LINE,
  what: 'Brand strategy, brand and product audits, and the design and build work that follows them.',
  contact: `https://wa.me/${BUSINESS_WHATSAPP}`,
  contactLabel: 'Message Ahmed on WhatsApp',
}

export interface GateFailure {
  rule: string
  detail: string
}

export interface GateResult {
  ok: boolean
  failures: GateFailure[]
}

/** The sentence that must not exist anywhere in the product. */
export const FORBIDDEN_COPY = ['did not come back', 'did not render']

/** Failing checks that no finding in the list speaks for. */
export function failedChecksWithoutFinding(report: ScanReport, findings: Finding[]): ScanCheck[] {
  const failing = (report.checks ?? []).filter((check) => check.state === 'fail')
  return failing.filter((check) => {
    const topic = CHECK_TOPICS[check.id]
    return !findings.some((finding) => {
      if (finding.id === `check-${check.id}`) return true
      if (check.evidenceUrl && finding.sourceUrl !== check.evidenceUrl) return false
      if (!topic) return false
      return topic.test(`${finding.title} ${finding.observed} ${finding.evidence.measured}`)
    })
  })
}

export function gateReport(
  report: ScanReport,
  findings: Finding[],
  copy: ReportCopy,
  author: AuthorBlockData = AUTHOR,
): GateResult {
  const failures: GateFailure[] = []
  const facts = reportFacts(report, findings)

  // 1. Nothing may be argued from a page that did not answer 200.
  for (const finding of findings) {
    const page = pageFor(report, finding.sourceUrl)
    if (!page) {
      failures.push({
        rule: 'finding-page-read',
        detail: `"${finding.title}" cites ${finding.sourceUrl ?? 'no page'}, which this pass did not read.`,
      })
      continue
    }
    if (!pageWasRead(page)) {
      failures.push({
        rule: 'finding-page-read',
        detail: `"${finding.title}" comes from ${page.url}, which answered ${page.status ?? 'nothing'}, not 200.`,
      })
    }
  }

  // 2. No sentence may state a number the run does not have.
  const allowed = allowedNumbers(facts)
  for (const [key, sentence] of Object.entries(copy)) {
    for (const number of numbersIn(sentence)) {
      if (!allowed.has(number)) {
        failures.push({
          rule: 'numbers-match-the-run',
          detail: `The "${key}" sentence states ${number}, which is not one of this run's counts.`,
        })
      }
    }
  }

  // 3. No card without evidence, and no apology printed in its place.
  for (const finding of findings) {
    if (finding.evidence.kinds.length === 0) {
      failures.push({
        rule: 'evidence-present',
        detail: `"${finding.title}" has no quote, no measured value and no render.`,
      })
    }
  }
  for (const [key, sentence] of Object.entries(copy)) {
    for (const forbidden of FORBIDDEN_COPY) {
      if (sentence.toLowerCase().includes(forbidden)) {
        failures.push({ rule: 'no-apology-copy', detail: `The "${key}" sentence apologises instead of showing evidence.` })
      }
    }
  }

  // 4. No report without the author block.
  if (!author.name.trim() || !author.what.trim() || !author.contact.trim()) {
    failures.push({ rule: 'author-block', detail: 'The report has no name, no line on what he does, or no contact route.' })
  } else if (author.name !== BRAND_LINE) {
    failures.push({ rule: 'author-block', detail: `The author line reads "${author.name}", not "${BRAND_LINE}".` })
  }

  // 4b. The number printed on a client report is his business number, exactly.
  const printed = (author.contact.match(/\d{6,}/g) ?? []).join('')
  if (!printed.includes(BUSINESS_WHATSAPP) || (author.contact.match(/\d{6,}/g) ?? []).some((run) => run !== BUSINESS_WHATSAPP)) {
    failures.push({
      rule: 'author-contact',
      detail: `The report prints ${printed || 'no number'}, and the business number on record is ${BUSINESS_WHATSAPP}.`,
    })
  }

  // 5. A failed check is never left out of the report.
  for (const check of failedChecksWithoutFinding(report, findings)) {
    failures.push({
      rule: 'every-failed-check-shown',
      detail: `The check "${check.label}" failed and no finding shows it.`,
    })
  }

  // 6. A sitemap or robots "not found" needs the address it tried.
  for (const check of report.checks ?? []) {
    if (check.state !== 'fail') continue
    if (check.id !== 'sitemap' && check.id !== 'robots') continue
    if (!check.evidenceUrl) {
      failures.push({
        rule: 'sitemap-and-robots-followed',
        detail: `The ${check.id} check says it was not found without naming the address it read.`,
      })
    }
  }

  return { ok: failures.length === 0, failures }
}
