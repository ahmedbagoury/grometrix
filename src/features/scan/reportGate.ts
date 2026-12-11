import { BRAND_LINE, pageFor, type ScanCheck, type ScanPage, type ScanReport } from '@/domain/scan'
import { CHECK_TOPICS, type Finding } from './reportModel'

/**
 * The gate: every finding in a report is sorted before a line of it is shown.
 *
 * It answers one question per finding: can this be proved from what the pass
 * actually read? A finding that can is verified. One whose source the pass could
 * not read, or whose check could not run, is unverified: it still appears, in its
 * own section, never counted and never phrased as a fact about the business. One
 * that contradicts its own evidence is failed and dropped, with the reason shown
 * in that same section.
 *
 * The report always renders. The gate's teeth are in what it will and will not
 * call verified, not in withholding the page: a client who sees nothing learns
 * nothing, and a page held back is a report that never happened.
 */

/** The three states a finding can be in. Only the first counts in the totals. */
export type FindingState = 'verified' | 'unverified' | 'failed'

export interface FindingVerdict {
  finding: Finding
  state: FindingState
  /** One line, printed with the item when it is not verified. Empty when verified. */
  reason: string
}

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
  /** Items the pass could not verify. Stated in the report, never counted. */
  unverified: number
}

/** A page counts as read only when it answered 200. Everything else is not read. */
export function pageWasRead(page: ScanPage): boolean {
  return page.status === 200
}

export function reportFacts(report: ScanReport, findings: Finding[], unverified = 0): ReportFacts {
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
    unverified,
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
  unverified: string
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
    unverified:
      facts.unverified === 0
        ? 'Every item in this pass was verified against what the pass read.'
        : `${facts.unverified} ${plural(facts.unverified, 'item', 'items')} could not be verified. They are listed below, ` +
          `they are not counted in the totals above, and they are not facts about the business.`,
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

/**
 * Where one finding stands: verified, unverified, or failed against its own evidence.
 *
 * An absence claim ("no sitemap") has nothing to quote, so it is proved by the
 * request the pass made: the address, the answer and the time. A positive claim
 * proved that way is a contradiction and is dropped.
 */
export function findingVerdict(report: ScanReport, finding: Finding): FindingVerdict {
  const page = pageFor(report, finding.sourceUrl)
  const absent = finding.evidence.absent
  const claimsAbsent = finding.assertsAbsence
  const hasPageEvidence = finding.evidence.kinds.some((kind) => kind !== 'checked_absent')

  if (claimsAbsent) {
    if (page && pageWasRead(page)) {
      // The thing it says is missing sits on a page this pass read: either what was
      // read proves it, or the claim contradicts the page.
      return hasPageEvidence
        ? { finding, state: 'verified', reason: '' }
        : { finding, state: 'failed', reason: `${page.url} answered 200, so it is not missing.` }
    }
    if (absent) {
      if (finding.sourceUrl && absent.url !== finding.sourceUrl) {
        return {
          finding,
          state: 'failed',
          reason: `It cites ${finding.sourceUrl}, but the request went to ${absent.url}.`,
        }
      }
      return { finding, state: 'verified', reason: '' }
    }
    if (page) {
      return {
        finding,
        state: 'unverified',
        reason: `${page.url} answered ${page.status ?? 'nothing'}, so nothing is claimed from it.`,
      }
    }
    return {
      finding,
      state: 'unverified',
      reason: 'The pass recorded no request behind this claim, so nothing shows the thing is not there.',
    }
  }

  if (absent) {
    return {
      finding,
      state: 'failed',
      reason: 'It states a fact about the site from a request that came back empty.',
    }
  }
  if (!page) {
    return {
      finding,
      state: 'unverified',
      reason: `It cites ${finding.sourceUrl ?? 'no page'}, which this pass did not read.`,
    }
  }
  if (!pageWasRead(page)) {
    return {
      finding,
      state: 'unverified',
      reason: `${page.url} answered ${page.status ?? 'nothing'}, so nothing is claimed from it.`,
    }
  }
  if (finding.evidence.kinds.length === 0) {
    return { finding, state: 'unverified', reason: 'It carries no quote, no measurement and no render.' }
  }
  return { finding, state: 'verified', reason: '' }
}

export interface SortedFindings {
  verified: Finding[]
  unverified: FindingVerdict[]
  failed: FindingVerdict[]
}

/** Every finding in one of the three states. */
export function sortFindings(report: ScanReport, findings: Finding[]): SortedFindings {
  const verdicts = findings.map((finding) => findingVerdict(report, finding))
  return {
    verified: verdicts.filter((verdict) => verdict.state === 'verified').map((verdict) => verdict.finding),
    unverified: verdicts.filter((verdict) => verdict.state === 'unverified'),
    failed: verdicts.filter((verdict) => verdict.state === 'failed'),
  }
}

export interface GateResult extends SortedFindings {
  /** Report-level problems. None of them withholds the report: the renderer hides
   *  or replaces the part that cannot be proved. */
  issues: GateFailure[]
}

/** Sorts every finding, and lists what is wrong with the report's own furniture. */
export function gateReport(
  report: ScanReport,
  findings: Finding[],
  copy: ReportCopy,
  author: AuthorBlockData = AUTHOR,
): GateResult {
  const { verified, unverified, failed } = sortFindings(report, findings)
  const issues: GateFailure[] = []
  const facts = reportFacts(report, verified, unverified.length)

  // No sentence may state a number the run does not have.
  const allowed = allowedNumbers(facts)
  for (const [key, sentence] of Object.entries(copy)) {
    for (const number of numbersIn(sentence)) {
      if (!allowed.has(number)) {
        issues.push({
          rule: 'numbers-match-the-run',
          detail: `The "${key}" sentence states ${number}, which is not one of this run's counts.`,
        })
      }
    }
  }

  // No apology printed in place of evidence.
  for (const [key, sentence] of Object.entries(copy)) {
    for (const forbidden of FORBIDDEN_COPY) {
      if (sentence.toLowerCase().includes(forbidden)) {
        issues.push({ rule: 'no-apology-copy', detail: `The "${key}" sentence apologises instead of showing evidence.` })
      }
    }
  }

  // No report without the author block, and never a wrong number in it.
  if (!author.name.trim() || !author.what.trim() || !author.contact.trim()) {
    issues.push({ rule: 'author-block', detail: 'The report has no name, no line on what he does, or no contact route.' })
  } else if (author.name !== BRAND_LINE) {
    issues.push({ rule: 'author-block', detail: `The author line reads "${author.name}", not "${BRAND_LINE}".` })
  }
  const printed: string[] = author.contact.match(/\d{6,}/g) ?? []
  if (!printed.includes(BUSINESS_WHATSAPP) || printed.some((run) => run !== BUSINESS_WHATSAPP)) {
    issues.push({
      rule: 'author-contact',
      detail: `The report prints ${printed.join('') || 'no number'}, and the business number on record is ${BUSINESS_WHATSAPP}.`,
    })
  }

  return { verified, unverified, failed, issues }
}
