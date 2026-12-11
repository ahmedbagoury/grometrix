/**
 * The structured record behind a scan.
 *
 * The report the client reads is prose; this is the same reading as data, so it
 * can be stored, validated, reviewed and later promoted into an audit record.
 * Every finding here is built from something the scanner actually measured or
 * something a page actually said, and nothing that fails validation is kept.
 *
 * The field names are the ones the app already uses for a finding (problem,
 * impact, effort, expectedImpact, service, evidenceSource) so this maps onto the
 * existing Finding type without a translation layer, plus the evidence references
 * the spec asks for.
 *
 * This file is imported by the edge function with an explicit `.ts` extension and
 * by the app's tests without one, so it must stay free of Deno and DOM APIs.
 */

export type BusinessClass = 'restaurant' | 'retail' | 'service' | 'b2b' | 'unknown'

export type Category = 'brand' | 'digital_ux' | 'marketing' | 'sales_growth' | 'finance' | 'operations' | 'market_competitor'
export type Priority = 'critical' | 'high' | 'medium' | 'low'
export type Effort = 'low' | 'medium' | 'high'

/** The app's own four evidence sources, unchanged. */
export type EvidenceSource = 'verified' | 'client_provided' | 'assumption' | 'missing'

/** The spec's finer classification, carried alongside. */
export type EvidenceType =
  | 'verified_website_content'
  | 'website_stated_claim'
  | 'missing_information'
  | 'unverified_assumption'
  | 'not_measured'

export interface EvidenceRef {
  url: string
  pageTitle: string
  accessDate: string
  quote: string
  evidenceType: EvidenceType
}

/**
 * How a finding is evidenced, said plainly at the point the client reads it.
 *
 * quoted:   the card carries words that are on the page we read.
 * measured: one of our own checks measured it (a count, a status, a missing page).
 * assessed: the writer's judgement, with no measurement behind it. Allowed, and
 *           labelled as judgement rather than dressed as evidence.
 * A finding never changes class to make a count look better.
 */
export type EvidenceClass = 'quoted' | 'measured' | 'assessed'

export interface StructuredFinding {
  id: string
  title: string
  category: Category
  problem: string
  impact: string
  recommendation: string
  priority: Priority
  effort: Effort
  expectedImpact: string
  service: string
  evidenceSource: EvidenceSource
  evidenceClass: EvidenceClass
  evidence: EvidenceRef[]
  status: 'ai_generated'
}

export interface InspectedPage {
  title: string
  url: string
  accessDate: string
  status: 'read' | 'partial' | 'failed' | 'not_found'
  kind: string
  httpStatus: number | null
  words: number
}

export type DimensionStatus = 'yes' | 'partial' | 'no' | 'not_measured'

export interface Assessment {
  dimension: string
  status: DimensionStatus
  observation: string
  evidenceUrls: string[]
}

export interface BusinessUnderstanding {
  businessName: string
  businessClass: BusinessClass
  businessModel: string[]
  targetAudience: string
  geographicMarket: string
  productsServices: string[]
  valueProposition: string
  conversionActions: string[]
  unknownInformation: string[]
}

export interface StructuredRecommendation {
  order: number
  horizon: 'now' | 'next' | 'later' | ''
  text: string
  sourceUrl: string | null
}

export interface StructuredReport {
  auditType: 'website_intelligence'
  url: string
  finalUrl: string
  accessDate: string
  businessUnderstanding: BusinessUnderstanding
  inspectedPages: InspectedPage[]
  assessment: Assessment[]
  findings: StructuredFinding[]
  competitors: unknown[]
  comparison: unknown[]
  limitations: string[]
  recommendations: StructuredRecommendation[]
}

export interface Rejection {
  index: number
  reason: string
}

export interface StructureInput {
  url: string
  finalUrl: string
  fetchedAt: string
  businessClass: BusinessClass
  business: { name: string; whatItIs: string; audience: string }
  buyerView: { text: string; sourceUrl: string | null; quote: string }[]
  gaps: { gap: string; closes: string; sourceUrl: string | null; quote: string }[]
  actions: { order: number; text: string; sourceUrl: string | null }[]
  checks: { id: string; label: string; state: 'pass' | 'fail' | 'unknown'; detail: string; evidenceUrl: string | null; closes: string }[]
  pages: {
    url: string
    kind: string
    status: number | null
    title: string
    description: string
    h1: string
    words: number
    prices: string[]
    hasForm: boolean
    error?: string
  }[]
  competitors: { url: string; businessName: string; reached: boolean }[]
  modelUsed: boolean
  /** The words each page carried, for checking a quotation against the page. */
  pageTexts?: Record<string, string>
  /** The buyer-cost sentence per check, owned by the caller so the copy lives in one place. */
  buyerCost: Record<string, string>
  checkPriority: Record<string, string>
}

const CATEGORIES = new Set<string>(['brand', 'digital_ux', 'marketing', 'sales_growth', 'finance', 'operations', 'market_competitor'])
const PRIORITIES: Priority[] = ['critical', 'high', 'medium', 'low']
const EFFORTS: Effort[] = ['low', 'medium', 'high']
const SOURCES: EvidenceSource[] = ['verified', 'client_provided', 'assumption', 'missing']
const EVIDENCE_TYPES: EvidenceType[] = [
  'verified_website_content',
  'website_stated_claim',
  'missing_information',
  'unverified_assumption',
  'not_measured',
]

/** Which part of the audit a failed check belongs to. A missing heading is a
 *  brand problem before it is a technical one; a missing price is a sales one. */
const CHECK_CATEGORY: Record<string, Category> = {
  reachable: 'digital_ux',
  title: 'brand',
  description: 'brand',
  headline: 'brand',
  staging: 'brand',
  contact: 'sales_growth',
  terms: 'operations',
  menu: 'sales_growth',
  order: 'sales_growth',
  services: 'sales_growth',
  catalogue: 'sales_growth',
  prices: 'sales_growth',
  alt: 'digital_ux',
  sitemap: 'digital_ux',
  robots: 'digital_ux',
}

/** How much work the fix usually is. Low means an afternoon on one page. */
const CHECK_EFFORT: Record<string, Effort> = {
  reachable: 'medium',
  title: 'low',
  description: 'low',
  headline: 'low',
  staging: 'low',
  contact: 'low',
  terms: 'medium',
  menu: 'low',
  order: 'low',
  services: 'medium',
  catalogue: 'medium',
  prices: 'low',
  alt: 'medium',
  sitemap: 'low',
  robots: 'low',
}

/** The service that closes it, named only where the finding justifies one. */
const CHECK_SERVICE: Record<string, string> = {
  reachable: 'Website Development',
  title: 'Content Strategy & Production',
  description: 'Content Strategy & Production',
  headline: 'Brand Strategy & Positioning',
  staging: 'Website Development',
  contact: 'UX/UI Design & CRO',
  terms: 'Content Strategy & Production',
  menu: 'Content Strategy & Production',
  order: 'UX/UI Design & CRO',
  services: 'Content Strategy & Production',
  catalogue: 'UX/UI Design & CRO',
  prices: 'Content Strategy & Production',
  alt: 'SEO',
  sitemap: 'SEO',
  robots: 'SEO',
}

/** What fixing it can produce, in the cautious register the spec asks for: what
 *  becomes possible for the buyer, never a number or a promised return. */
const CHECK_EXPECTED: Record<string, string> = {
  reachable: 'The page answers when a buyer opens it, which is the only version of any other improvement that can reach them.',
  title: 'The business is named in the tab, the bookmark and the search result, so a buyer can tell it apart from the next one.',
  description: 'A search result shows what the business does instead of only its name, which may make a buyer likelier to open it.',
  headline: 'A buyer can tell what is sold within the first screen rather than by scrolling for it.',
  staging: 'A buyer reads a finished page instead of a draft, which removes a reason to doubt the business is open.',
  contact: 'A buyer with a question has somewhere to put it, so the question can become an enquiry instead of an exit.',
  terms: 'A buyer can check delivery, returns and conditions before paying, which is when those questions decide the purchase.',
  menu: 'A buyer can see what is served and at what price without asking, so the decision can be made from the page.',
  order: 'A buyer can act from the page they are already on, without hunting for a phone number or a branch.',
  services: 'A buyer can confirm the business does the work they came for, so the enquiry is worth making.',
  catalogue: 'The site can be shopped rather than only read, so a buyer can evaluate the offer page by page.',
  prices: 'A buyer can compare the offer without asking for a number, which is where most comparisons stop.',
  alt: 'Images carry text a search engine can index and a screen reader can read, so that part of the page reaches more buyers.',
  sitemap: 'Search engines can find pages that no page links to, which may shorten the time before they are indexed.',
  robots: 'Search engines are allowed to read the pages meant to be found.',
}

function clean(text: string | undefined | null, max = 400): string {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function sentence(text: string): string {
  const value = clean(text, 600)
  if (!value) return ''
  const capitalised = value.charAt(0).toUpperCase() + value.slice(1)
  return /[.!?]$/.test(capitalised) ? capitalised : `${capitalised}.`
}

/** A title from the finding's own words: the first sentence, cut at a word
 *  boundary. It never adds a word the report did not say. */
function titleOf(text: string, max = 88): string {
  const first = clean(text, 600).split(/(?<=[.!?])\s/)[0] ?? ''
  const base = first.replace(/[.!?]+$/, '')
  if (base.length <= max) return base
  const cut = base.slice(0, max)
  const at = cut.lastIndexOf(' ')
  const kept = (at > 30 ? cut.slice(0, at) : cut).replace(/[,;:]$/, '')
  return kept === base ? kept : `${kept}…`
}

function dayOf(iso: string): string {
  return iso.slice(0, 10)
}

const STOP = new Set(['the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'has', 'are', 'was', 'not', 'but', 'its', 'their', 'they', 'there', 'what', 'when', 'which', 'into', 'than', 'then', 'them'])

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 3 && !STOP.has(word)),
  )
}

function overlap(a: Set<string>, b: Set<string>): number {
  let shared = 0
  for (const word of a) if (b.has(word)) shared += 1
  return shared
}

/**
 * The same rules the app applies to a finding before it is stored
 * (src/domain/validation.ts, validateFinding), plus the evidence references the
 * spec requires. Kept in step by src/tests/scan-structure.test.ts, which runs one
 * fixture through both.
 */
/** Is this quotation actually on the page? Normalised, first eight significant words. */
export function onPage(quote: string, url: string, pageTexts: Record<string, string> = {}): boolean {
  const page = pageTexts[url]
  const cleaned = clean(quote)
  if (!page || cleaned.length < 13) return false
  const quoteText = flatten(cleaned)
  const body = flatten(page)
  const words = quoteText.split(' ').filter((word) => word.length > 3)
  const shortest = words.slice(0, 8).join(' ')
  return body.includes(quoteText) || (shortest.length > 12 && body.includes(shortest))
}

function flatten(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function validateFinding(
  finding: StructuredFinding,
  knownUrls: string[],
  pageTexts: Record<string, string> = {},
): Rejection | null {
  if (!clean(finding.title)) return { index: -1, reason: 'Finding title is required.' }
  if (!CATEGORIES.has(finding.category)) return { index: -1, reason: `Unknown category "${finding.category}".` }
  if (!clean(finding.problem)) return { index: -1, reason: 'Describe the problem.' }
  if (!clean(finding.impact)) return { index: -1, reason: 'Explain why it matters to the business.' }
  if (!clean(finding.recommendation)) return { index: -1, reason: 'Add the recommended action.' }
  if (!clean(finding.expectedImpact)) return { index: -1, reason: 'Describe the expected impact.' }
  if (!PRIORITIES.includes(finding.priority)) return { index: -1, reason: `Unknown priority "${finding.priority}".` }
  if (!EFFORTS.includes(finding.effort)) return { index: -1, reason: `Unknown effort "${finding.effort}".` }
  if (!SOURCES.includes(finding.evidenceSource)) return { index: -1, reason: `Unknown evidence source "${finding.evidenceSource}".` }
  if (!Array.isArray(finding.evidence) || finding.evidence.length === 0) {
    return { index: -1, reason: 'A finding must cite the page it was argued from.' }
  }
  for (const ref of finding.evidence) {
    if (!ref.url) return { index: -1, reason: 'An evidence reference has no page URL.' }
    if (!knownUrls.includes(ref.url)) return { index: -1, reason: `Evidence cites a page that was not read: ${ref.url}` }
    if (!EVIDENCE_TYPES.includes(ref.evidenceType)) return { index: -1, reason: `Unknown evidence type "${ref.evidenceType}".` }
    if (ref.evidenceType === 'verified_website_content') {
      if (!clean(ref.quote)) return { index: -1, reason: 'A verified finding must quote the page it cites.' }
      // "not known" is what the writer says when it found nothing, not words on the
      // page: it cannot stand as a quotation from a page.
      if (/^(not known|unknown|n\/a|none|-+|not stated)$/i.test(clean(ref.quote))) {
        return { index: -1, reason: 'A verified finding quotes "not known", which is not a quotation from the page.' }
      }
      // The quotation has to be on the page. A writer that summarises instead of
      // quoting produces a finding that looks evidenced and is not.
      if (pageTexts[ref.url] && !onPage(ref.quote, ref.url, pageTexts)) {
        return { index: -1, reason: `The quotation is not on the page it cites: "${clean(ref.quote, 60)}"` }
      }
    }
    if (finding.evidenceClass === 'quoted' && ref.evidenceType !== 'verified_website_content') {
      return { index: -1, reason: 'A quoted finding must carry a verified_website_content reference.' }
    }
    if (finding.evidenceClass === 'measured' && ref.evidenceType === 'verified_website_content') {
      return { index: -1, reason: 'A measured finding cannot claim a quotation.' }
    }
    if (!ref.accessDate) return { index: -1, reason: 'An evidence reference has no access date.' }
  }
  if (finding.evidenceSource === 'verified' && !finding.evidence.some((ref) => clean(ref.quote))) {
    return { index: -1, reason: 'Verified findings must quote the page they cite.' }
  }
  return null
}

function pageFor(pages: StructureInput['pages'], url: string | null): StructureInput['pages'][number] | null {
  if (!url) return null
  return pages.find((page) => page.url === url) ?? null
}

function evidenceFor(page: StructureInput['pages'][number] | null, accessDate: string, quote: string, evidenceType: EvidenceType): EvidenceRef[] {
  if (!page) return []
  return [{ url: page.url, pageTitle: clean(page.title, 160) || page.url, accessDate, quote: clean(quote, 240), evidenceType }]
}

function dimensionOf(check: StructureInput['checks'][number] | undefined): DimensionStatus {
  if (!check) return 'not_measured'
  if (check.state === 'pass') return 'yes'
  if (check.state === 'fail') return 'no'
  return 'not_measured'
}

function modelFrom(input: StructureInput, checks: Map<string, StructureInput['checks'][number]>): string[] {
  const models: string[] = []
  const shop = checks.get('catalogue') ?? checks.get('menu')
  const services = checks.get('services')
  const prices = checks.get('prices')
  const contact = checks.get('contact')
  if (input.businessClass === 'restaurant') models.push('service_business', 'b2c')
  if (input.businessClass === 'retail') models.push('b2c')
  if (input.businessClass === 'b2b') models.push('b2b')
  if (input.businessClass === 'service') models.push('service_business')
  // A menu with prices is not a shop: a restaurant sells through an order route,
  // not a catalogue, so it is never recorded as e-commerce.
  if (input.businessClass !== 'restaurant' && shop && shop.state === 'pass' && prices && prices.state === 'pass') {
    models.push('e_commerce')
  }
  if (services && services.state === 'pass' && !models.includes('service_business')) models.push('service_business')
  if (contact && contact.state === 'pass' && !models.includes('e_commerce') && models.length === 0) models.push('lead_generation')
  return [...new Set(models)]
}

function conversionActions(checks: Map<string, StructureInput['checks'][number]>): string[] {
  const actions: string[] = []
  if (checks.get('order')?.state === 'pass') actions.push('order_or_booking')
  if (checks.get('contact')?.state === 'pass') actions.push('contact')
  if (checks.get('catalogue')?.state === 'pass' || checks.get('menu')?.state === 'pass') actions.push('browse_offer')
  return actions
}

/**
 * Turn one scan into the structured record.
 *
 * Findings come from two places, in this order: a gap the model wrote with a
 * quotation from a page it read, and a check the scanner ran that failed. The
 * second is what keeps the findings list honest when the model returns nothing
 * quotable: a failed check was measured on a page that was read, so it does not
 * need a quotation to be true, only a page and a date.
 */
export function buildStructured(input: StructureInput): { report: StructuredReport; rejected: Rejection[] } {
  const accessDate = dayOf(input.fetchedAt)
  const knownUrls = input.pages.map((page) => page.url)
  const checks = new Map(input.checks.map((check) => [check.id, check]))
  const rejected: Rejection[] = []
  const findings: StructuredFinding[] = []

  const push = (finding: StructuredFinding) => {
    const failure = validateFinding(finding, knownUrls, input.pageTexts ?? {})
    if (failure) {
      rejected.push({ index: findings.length, reason: `${finding.title || 'Untitled'}: ${failure.reason}` })
      return
    }
    findings.push(finding)
  }

  // 1. What the model wrote, when it wrote it against a page.
  input.gaps.forEach((gap, index) => {
    const page = pageFor(input.pages, gap.sourceUrl)
    const quote = clean(gap.quote, 240)
    const restatesCheck = input.checks.some(
      (check) => check.state === 'fail' && overlap(tokens(gap.gap), tokens(check.detail)) >= 3,
    )
    if (!page) {
      if (!restatesCheck) rejected.push({ index, reason: 'Gap cites no page that was read.' })
      return
    }
    if (!quote || !onPage(quote, page.url, input.pageTexts)) {
      // No quotation, or a quotation the page never carried: the writer's
      // judgement, kept and labelled as judgement, never dressed as evidence.
      // The deterministic fallback restating a failed check is left to the check
      // below, which has the measurement.
      if (restatesCheck) return
      const problem = sentence(gap.gap)
      push({
        id: `gap-${index + 1}`,
        title: titleOf(problem),
        category: CHECK_CATEGORY[checkForText(problem) ?? ''] ?? 'brand',
        problem,
        impact: input.buyerCost[checkForText(problem) ?? ''] ?? input.buyerCost.default,
        recommendation: sentence(gap.closes) || 'Name the page and the change it needs.',
        priority: (input.checkPriority[checkForText(problem) ?? ''] as Priority) ?? 'medium',
        effort: CHECK_EFFORT[checkForText(problem) ?? ''] ?? 'medium',
        expectedImpact: CHECK_EXPECTED[checkForText(problem) ?? ''] ?? 'The buyer can act on what the page says without asking for it.',
        service: CHECK_SERVICE[checkForText(problem) ?? ''] ?? '',
        evidenceSource: 'assumption',
        evidenceClass: 'assessed',
        evidence: evidenceFor(page, accessDate, `Assessed from ${page.url}`, 'unverified_assumption'),
        status: 'ai_generated',
      })
      return
    }
    const problem = sentence(gap.gap)
    push({
      id: `gap-${index + 1}`,
      title: titleOf(problem),
      category: CHECK_CATEGORY[checkForText(problem) ?? ''] ?? 'brand',
      problem,
      impact: input.buyerCost[checkForText(problem) ?? ''] ?? input.buyerCost.default,
      recommendation: sentence(gap.closes) || 'Name the page and the change it needs.',
      priority: (input.checkPriority[checkForText(problem) ?? ''] as Priority) ?? 'medium',
      effort: CHECK_EFFORT[checkForText(problem) ?? ''] ?? 'medium',
      expectedImpact: CHECK_EXPECTED[checkForText(problem) ?? ''] ?? 'The buyer can act on what the page says without asking for it.',
      service: CHECK_SERVICE[checkForText(problem) ?? ''] ?? '',
      evidenceSource: 'verified',
      evidenceClass: 'quoted',
      evidence: evidenceFor(page, accessDate, quote, 'verified_website_content'),
      status: 'ai_generated',
    })
  })

  // 2. What the scanner measured and the model did not cover.
  //
  // "Did not cover" is decided by which check the model's own words are about, not
  // by counting shared words: a model finding called "Six images missing alt text"
  // and the alt check are the same defect even though they share two words.
  const covered = new Set(
    findings.map((finding) => checkForText(`${finding.title} ${finding.problem}`)).filter((id): id is string => Boolean(id)),
  )
  const seen = findings.map((finding) => tokens(`${finding.title} ${finding.problem}`))
  for (const check of input.checks) {
    if (check.state !== 'fail') continue
    if (covered.has(check.id)) continue
    const problem = sentence(check.detail)
    if (!problem) continue
    const key = tokens(problem)
    if (seen.some((other) => overlap(key, other) >= 3)) continue
    const page = pageFor(input.pages, check.evidenceUrl) ?? input.pages[0] ?? null
    push({
      id: `check-${check.id}`,
      title: titleOf(problem),
      category: CHECK_CATEGORY[check.id] ?? 'digital_ux',
      problem,
      impact: input.buyerCost[check.id] ?? input.buyerCost.default,
      recommendation: sentence(check.closes) || 'Name the page and the change it needs.',
      priority: (input.checkPriority[check.id] as Priority) ?? 'medium',
      effort: CHECK_EFFORT[check.id] ?? 'medium',
      expectedImpact: CHECK_EXPECTED[check.id] ?? 'The buyer can act on what the page says without asking for it.',
      service: CHECK_SERVICE[check.id] ?? '',
      evidenceSource: 'missing',
      evidenceClass: 'measured',
      evidence: evidenceFor(page, accessDate, '', 'missing_information'),
      status: 'ai_generated',
    })
    seen.push(key)
  }

  const assessment: Assessment[] = [
    {
      dimension: 'business_clarity',
      status: dimensionOf(checks.get('headline')),
      observation:
        checks.get('headline')?.state === 'pass'
          ? 'The home page opens with a statement of what is sold.'
          : checks.get('headline')?.state === 'fail'
            ? 'The home page does not open with a statement of what is sold.'
            : 'The opening of the home page could not be read.',
      evidenceUrls: [checks.get('headline')?.evidenceUrl ?? input.finalUrl],
    },
    {
      dimension: 'product_or_service_information',
      status: dimensionOf(checks.get('catalogue') ?? checks.get('menu') ?? checks.get('services')),
      observation:
        (checks.get('catalogue') ?? checks.get('menu') ?? checks.get('services'))?.state === 'pass'
          ? 'A page that lists what is sold was read.'
          : 'No page listing what is sold was read.',
      evidenceUrls: [(checks.get('catalogue') ?? checks.get('menu') ?? checks.get('services'))?.evidenceUrl ?? input.finalUrl],
    },
    {
      dimension: 'pricing_and_commercial_transparency',
      status: checks.get('prices')?.state === 'pass' ? 'yes' : 'partial',
      observation:
        checks.get('prices')?.state === 'pass'
          ? 'Prices were found on the pages read.'
          : 'No price was found on the pages read. Whether a quotation route stands in for one was not verified.',
      evidenceUrls: [checks.get('prices')?.evidenceUrl ?? input.finalUrl],
    },
    {
      dimension: 'contact_and_conversion',
      status: dimensionOf(checks.get('contact')),
      observation:
        checks.get('contact')?.state === 'pass'
          ? 'A way to contact the business was found on the pages read.'
          : 'No contact route was found on the pages read.',
      evidenceUrls: [checks.get('contact')?.evidenceUrl ?? input.finalUrl],
    },
    {
      dimension: 'policies_and_purchase_conditions',
      status: dimensionOf(checks.get('terms')),
      observation:
        checks.get('terms')?.state === 'pass'
          ? 'A policy page (terms, shipping or returns) is linked from the site.'
          : 'No terms, shipping or returns page was found.',
      evidenceUrls: [checks.get('terms')?.evidenceUrl ?? input.finalUrl],
    },
    {
      dimension: 'geographic_coverage',
      status: 'not_measured',
      observation: 'Not measured in this pass: no check reads where the business sells or delivers.',
      evidenceUrls: [],
    },
    {
      dimension: 'credibility_and_trust',
      status: 'not_measured',
      observation: 'Not measured in this pass: no check reads company details, addresses, team or dated updates.',
      evidenceUrls: [],
    },
    {
      dimension: 'communication_clarity',
      status: input.modelUsed ? 'partial' : 'not_measured',
      observation: input.modelUsed
        ? 'The pages were read for what they say; how the copy reads to a first-time buyer was assessed in prose only.'
        : 'Not measured in this pass: no written reading was produced.',
      evidenceUrls: [input.finalUrl],
    },
  ]

  const unknown: string[] = []
  if (!clean(input.business.audience) || /not known|does not say/i.test(input.business.audience)) {
    unknown.push('Target audience: the pages read do not state who the business is for.')
  }
  unknown.push('Geographic market: not established in this pass.')
  unknown.push('Products or services as a list: the pages were read, but no list was extracted.')
  unknown.push('Value proposition: not stated on the pages read in a form this pass could quote.')

  const report: StructuredReport = {
    auditType: 'website_intelligence',
    url: input.url,
    finalUrl: input.finalUrl,
    accessDate,
    businessUnderstanding: {
      businessName: clean(input.business.name, 120),
      businessClass: input.businessClass,
      businessModel: modelFrom(input, checks),
      targetAudience: clean(input.business.audience, 400) || 'not known',
      geographicMarket: '',
      productsServices: [],
      valueProposition: '',
      conversionActions: conversionActions(checks),
      unknownInformation: unknown,
    },
    inspectedPages: input.pages.map((page) => ({
      title: clean(page.title, 160),
      url: page.url,
      accessDate,
      status: page.error ? 'failed' : page.status !== null && page.status >= 400 ? 'partial' : 'read',
      kind: page.kind,
      httpStatus: page.status,
      words: page.words,
    })),
    assessment,
    findings,
    competitors: input.competitors.map((competitor) => ({
      url: competitor.url,
      businessName: competitor.businessName,
      reached: competitor.reached,
    })),
    comparison: [],
    limitations: [
      ...(input.modelUsed
        ? []
        : ['The written reading did not run for this scan: what is below is what the checks measured, not an assessment of the business.']),
      'Page renders are taken by a third-party service (Microlink, WordPress mShots, thum.io) and are not a visual inspection by this tool.',
      'No page was rendered on a phone: mobile layout was not measured.',
      'Competitor research was not run in this pass, so no comparison is claimed.',
      'No analytics, traffic, conversion or sales figure was available, and none is estimated.',
      'Forms were not submitted, so form delivery and response times were not tested.',
    ],
    recommendations: input.actions.map((action, index) => {
      const horizon = /^now\s*:/i.test(action.text) ? 'now' : /^next\s*:/i.test(action.text) ? 'next' : /^later\s*:/i.test(action.text) ? 'later' : ''
      return {
        order: action.order || index + 1,
        horizon,
        text: clean(action.text.replace(/^(now|next|later)\s*:\s*/i, ''), 400),
        sourceUrl: action.sourceUrl,
      }
    }),
  }

  return { report, rejected }
}

/** Which check a piece of model prose is about, so the sentence and the record
 *  agree on priority, effort and service. Deliberately narrow: it reads the
 *  words the checks already use and returns nothing when it is not sure. */
function checkForText(text: string): string | null {
  const lower = text.toLowerCase()
  const rules: [string, RegExp][] = [
    ['prices', /\bprice|pricing|cost|quote|quotation\b/],
    ['headline', /\bheadline|first line|what is sold|opening|hero\b/],
    ['title', /\bpage title|browser tab|search result\b/],
    ['description', /\bmeta description|description in search\b/],
    ['contact', /\bcontact|enquir|phone|whatsapp|email address\b/],
    ['terms', /\bterms|conditions|shipping|delivery|returns?|refunds?\b/],
    ['menu', /\bmenu|dishes\b/],
    ['order', /\border|booking|reserve|checkout\b/],
    ['catalogue', /\bcatalogue|catalog|product list|shop page\b/],
    ['services', /\bservices?\b/],
    ['alt', /\balt text|image text\b/],
    ['sitemap', /\bsitemap\b/],
    ['robots', /\brobots\b/],
  ]
  for (const [id, pattern] of rules) if (pattern.test(lower)) return id
  return null
}
