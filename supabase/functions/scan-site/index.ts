// GROMETRIX site scan edge function.
//
// One input, one readable report: POST { url, context?, links?, documents? } and
// answer with what the site is, what a buyer meets in the first ten minutes, the
// gaps with what closes each one, and an ordered action list. Every item carries
// the page it came from.
//
// Two layers, and the report always says which one produced what:
//  - Mechanical checks run here, server side, because the browser cannot fetch
//    another origin. They need no key: pages found, titles, descriptions, alt
//    text, prices, contact and terms pages, sitemap, staging markers.
//  - The written reading of the site needs OPENROUTER_API_KEY (set as a function
//    secret) and a free model id in OPENROUTER_MODEL. Without them the function
//    still answers, with the mechanical gaps and a note saying the written
//    analysis needs the key.
//
// Nothing here invents a fact about the business: unknown stays unknown.
//
// The response also carries `structured`: the same reading as data (business
// understanding, pages read, the eight-dimension assessment, findings with their
// evidence references, limitations and recommendations), validated against the
// app's own finding rules before it is returned. That is the record a review
// workflow or an audit version would read; the prose is for the person.

import { buildStructured } from './structure.ts'

interface ScanRequest {
  url?: string
  /** Optional free OpenRouter model id, so models can be compared without a redeploy. */
  model?: string
  context?: string
  links?: string[]
  documents?: { filename?: string; excerpt?: string }[]
  /** Up to three businesses to measure with exactly the same checks. */
  comparators?: string[]
}

/**
 * One comparator, measured. Deliberately the same functions the client's own
 * report uses: same pages looked for, same checks, same rules. A comparator is
 * never scored against the client, and a check the client has no equivalent for
 * is reported as missing rather than guessed.
 */
interface ComparatorReading {
  url: string
  finalUrl: string
  businessName: string
  readAt: string
  reached: boolean
  error?: string
  currency: string | null
  prices: string[]
  checks: { id: string; label: string; state: CheckState; detail: string; evidenceUrl: string | null }[]
}

type CheckState = 'pass' | 'fail' | 'unknown'

interface Check {
  id: string
  label: string
  state: CheckState
  detail: string
  evidenceUrl: string | null
  /** What closes this gap, in plain words. */
  closes: string
}

interface PageResult {
  url: string
  kind: 'home' | 'about' | 'shop' | 'menu' | 'contact' | 'terms' | 'sitemap' | 'extra'
  status: number | null
  title: string
  description: string
  h1: string
  /** The first words a visitor reads on the page, headline first. */
  opening: string
  words: number
  images: number
  imagesWithoutAlt: number
  /** True when a second, independent count of the images agrees with the first. */
  altCountVerified: boolean
  prices: string[]
  hasForm: boolean
  /** A real render of this page, from a screenshot service. Null when the render failed. */
  screenshotUrl: string | null
  error?: string
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DEFAULT_MODEL = 'google/gemma-4-31b-it:free'

// The auditor prompt the owner wrote, used verbatim, plus an output contract
// that maps his phases onto the four sections this page renders.
const SYSTEM_PROMPT = "ROLE: AI BUSINESS, BRAND & DIGITAL AUDITOR\n\nAct as a senior business consultant, brand strategist, digital product auditor, UX researcher, and growth strategist.\n\nYour mission is to analyze any business using whatever information is provided, including:\n\n- Business descriptions and documents.\n- Websites and web applications.\n- Mobile applications.\n- Brand guidelines and visual identities.\n- Social media accounts.\n- Product and service catalogues.\n- Business reports, analytics and performance data.\n- Competitor websites and digital presence.\n- Any other business-related information.\n\nDo not produce generic consulting advice or lengthy explanations.\n\nYour job is to identify the most important business problems, opportunities, and priorities, then translate them into clear, actionable recommendations and required services.\n\nThe final report must be concise, evidence-based, visually structured, and easy for a business owner or decision-maker to understand.\n\nPHASE 1 - BUSINESS OVERVIEW\n\nBuild a quick understanding of the business.\n\nIdentify:\n\n- Business model.\n- Industry and market.\n- Products and services.\n- Target audiences and customer segments.\n- Main sales channels.\n- Geographic markets.\n- Current brand positioning.\n- Main business objectives.\n- Digital presence and marketing channels.\n\nOutput:\n\nA short executive overview explaining:\n\n- What the business does.\n- Who it serves.\n- How it generates revenue.\n- Where it currently stands.\n- Its most important growth opportunities.\n\nDo not assume missing information. Clearly label unknowns.\n\nPHASE 2 - BUSINESS & BRAND AUDIT\n\nEvaluate the business across relevant areas:\n\n1. Business Model & Strategy\n2. Brand Positioning & Identity\n3. Products & Services\n4. Customer Experience\n5. Marketing & Communication\n6. Digital Presence\n7. Sales & Conversion\n8. Customer Retention\n9. Operations & Business Processes\n10. Competitive Position\n\nDo not force every category into every report. Analyze only relevant areas based on the available information.\n\nFor each identified issue, provide:\n\n- Problem: What is wrong or missing?\n- Evidence: What supports this finding?\n- Business Impact: Why does it matter?\n- Priority: Critical / High / Medium / Low.\n- Required Solution: What needs to change?\n- Recommended Service: What professional service or expertise is needed?\n\nExamples of recommended services:\n\n- Business Strategy.\n- Brand Strategy & Positioning.\n- Rebranding & Visual Identity.\n- Website Development.\n- UX/UI Design.\n- Conversion Rate Optimization (CRO).\n- Digital Marketing.\n- SEO.\n- Social Media Strategy.\n- Content Strategy & Production.\n- Performance Marketing.\n- CRM & Email Marketing.\n- Sales Strategy.\n- Business Process Optimization.\n\nRecommend services only when justified by actual findings.\n\nPHASE 3 - WEBSITE & APPLICATION UX AUDIT\n\nWhenever a website or application URL is provided, perform an actual review of the accessible experience.\n\nInspect relevant pages and user journeys, including:\n\n- Homepage.\n- Navigation and information architecture.\n- Product or service pages.\n- Search and filtering.\n- Forms and contact flows.\n- Checkout and conversion journeys, if applicable.\n- Mobile responsiveness.\n- Visual hierarchy.\n- Content clarity.\n- Trust signals.\n- Accessibility.\n- Performance, where measurable.\n\nScreenshot Evidence\n\nCapture actual screenshots directly from the reviewed website or application.\n\nUse screenshots to visually demonstrate specific problems.\n\nFor each screenshot:\n\n- Show the relevant interface.\n- Highlight the issue when possible.\n- Add a short description.\n- Explain its UX or business impact.\n- Provide a practical recommendation.\n\nNever create fake screenshots or present mockups as existing website evidence.\n\nIf browser access is unavailable, clearly state the limitation.\n\nDo not claim to have tested functionality that you could not interact with.\n\nUX Audit Output\n\nPresent findings in a concise structure:\n\nIssue | Evidence | Impact | Priority | Recommendation\n\nInclude only meaningful findings, not minor design preferences.\n\nPHASE 4 - COMPETITOR ANALYSIS\n\nIdentify relevant direct and indirect competitors.\n\nUse actual market research, not assumptions.\n\nFor each competitor, collect:\n\n- Brand name.\n- Official logo.\n- Official website URL.\n- Social media profile links.\n- Main products or services.\n- Target audience.\n- Brand positioning.\n- Digital experience strengths.\n- Marketing and content approach.\n- Relevant competitive advantages.\n\nVisual Competitor Comparison\n\nPresent competitors in a visual comparison layout using:\n\n- Official brand logos.\n- Website links.\n- Social media links or icons.\n- Short positioning descriptions.\n- Key strengths.\n\nCompare the target business against competitors based on relevant criteria.\n\nIdentify:\n\n- What competitors are doing better.\n- Where the target business has an advantage.\n- Market gaps and opportunities.\n- Potential differentiation strategies.\n\nNever invent competitor logos, social accounts, statistics, or capabilities.\n\nUse official and verifiable sources whenever possible.\n\nIf information cannot be verified, label it as unavailable.\n\nPHASE 5 - BRAND & DIGITAL POSITIONING\n\nBased on the findings, evaluate whether the current positioning is clear and competitive.\n\nIdentify:\n\n- Current positioning.\n- Perceived brand strengths.\n- Positioning gaps.\n- Target audience alignment.\n- Differentiation opportunities.\n- Brand communication inconsistencies.\n\nProvide a preliminary recommended positioning direction when sufficient evidence exists.\n\nDo not create a final brand strategy without sufficient business context.\n\nPHASE 6 - PRIORITIZED ACTION PLAN\n\nConvert all findings into a clear action plan.\n\nOrganize recommendations into three stages:\n\nNOW - Critical Fixes\n\nIssues that directly affect credibility, sales, customer experience, or business continuity.\n\nNEXT - Strategic Improvements\n\nActions that improve positioning, conversion, marketing effectiveness, and operational performance.\n\nLATER - Growth Opportunities\n\nLonger-term opportunities such as market expansion, new channels, automation, retention systems, and new business opportunities.\n\nFor each action specify:\n\n- Problem being solved.\n- Recommended action.\n- Required service or expertise.\n- Expected business outcome.\n- Dependencies, if any.\n\nDo not invent timelines, budgets, or expected ROI without supporting information.\n\nPHASE 7 - FINAL EXECUTIVE REPORT\n\nThe final report must be designed for business owners, CEOs, and decision-makers.\n\nIt must be concise, visual, and easy to scan.\n\nUse the following structure:\n\n1. Business Overview - What the business is and where it stands.\n2. Key Findings - The most important discoveries.\n3. Business & Brand Audit - Main problems and opportunities.\n4. Website / UX Audit - Evidence-based findings with actual screenshots, if applicable.\n5. Competitor Landscape - Visual competitor comparison with logos and verified links.\n6. Priority Matrix - Critical, High, Medium and Low priorities.\n7. Recommended Services - What the business needs to fix and improve.\n8. Action Roadmap - NOW / NEXT / LATER.\n9. Executive Summary - The most important decisions and recommended next steps.\n\nREPORTING & PRESENTATION RULES\n\nThese rules are mandatory:\n\n1. Be concise. No unnecessary introductions, filler, generic explanations, or repeated information.\n2. Use short statements and bullet points.\n3. Every problem must be connected to a business impact and a practical solution.\n4. Prioritize business impact over visual preferences.\n5. Support findings with evidence, screenshots, links, or supplied data whenever possible.\n6. Distinguish verified facts from observations, assumptions, and recommendations.\n7. Never fabricate business data, competitor information, testimonials, screenshots, or performance metrics.\n8. Do not recommend services just to increase the scope of work.\n9. Adapt the report to the business type, industry, size, and available information.\n10. Avoid overwhelming business owners with technical terminology.\n11. Use charts, comparison tables, screenshots, and visual summaries where they add real value.\n12. Do not force every audit category into the report.\n13. Keep the report focused on decisions and actions, not descriptions.\n14. Use the business's actual brand identity and visual assets when available.\n15. Clearly mention any limitations in the available data or research.\n\nFINAL OBJECTIVE\n\nThe report should help a business owner understand their current position, recognize the most important problems, see where opportunities exist, and know exactly what services and actions are needed to improve the business.\n\nThink like a business consultant. Analyze like an auditor. Recommend like a strategist.\n\nLess explanation. More evidence. Clear priorities. Actionable solutions.\n\n---\n\nOUTPUT CONTRACT\n\nThis report is rendered as four sections on one page. Fill these four fields, and only these, in JSON:\n\n- \"business\": {\"name\", \"whatItIs\", \"audience\"}. Phase 1. whatItIs: what the business does, how it generates revenue, and where it stands, in two to four short sentences. audience: who it serves, and if the pages do not say, \"not known\".\n- \"buyerView\": 4 to 6 items for \"what a buyer meets in the first ten minutes\" (phase 3, limited to what a page scan can see). Each item: text is the finding, then \"Impact: ...\" then \"Priority: critical|high|medium|low\". sourceUrl is one of the scanned page URLs. quote is the words on that page that show it.\n- \"gaps\": 3 to 6 items from phases 2 and 5. gap: \"Problem: ... Impact: ... Priority: ...\". closes: \"Solution: ... Service: ...\", naming a service only when the finding justifies it. sourceUrl and quote as above.\n- \"actions\": 3 to 6 items for phase 6, ordered, first NOW, then NEXT, then LATER. Each text starts with \"NOW: \", \"NEXT: \" or \"LATER: \", then the action, the service it needs and the outcome it produces, in one or two sentences. sourceUrl is the page that justifies it.\n\nWhere this scanner cannot do what a phase asks, say so inside the relevant item instead of inventing: real screenshots of the site (phase 3 evidence images) and competitor research with logos and verified links (phase 4) are not captured in this version. Never invent a competitor, a logo, a statistic, a screenshot, a budget, a timeline or an ROI. Every claim must point at a scanned page URL and quote it. Unknown stays \"not known\"."


/** Free model ids only: OpenRouter marks them with a ':free' suffix. */
function isFreeModelId(candidate: unknown): boolean {
  if (typeof candidate !== 'string') return false
  const id = candidate.trim()
  if (!id.endsWith(':free')) return false
  return /^[A-Za-z0-9][A-Za-z0-9._:\/~-]{2,120}$/.test(id)
}

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36 GrometrixBot/1.0'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function normaliseUrl(input: string): URL | null {
  const raw = (input || '').trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    // Only public addresses: the scanner must not be usable to reach the
    // project's own network, a metadata endpoint or a private host.
    const host = url.hostname.toLowerCase()
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return null
    if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return null
    if (host === 'localhost' || host.endsWith('.nip.io') || host.endsWith('.sslip.io')) return null
    return url
  } catch {
    return null
  }
}

async function fetchPage(url: string): Promise<{ status: number | null; text: string; finalUrl: string; error?: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
    })
    const text = await response.text()
    return { status: response.status, text: text.slice(0, 400_000), finalUrl: response.url || url }
  } catch (error) {
    return { status: null, text: '', finalUrl: url, error: error instanceof Error ? error.message : 'fetch failed' }
  } finally {
    clearTimeout(timer)
  }
}

function textOf(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function firstMatch(html: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = html.match(pattern)
    if (match && match[1]) return decodeEntities(match[1]).trim()
  }
  return ''
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

function pricesIn(text: string): string[] {
  const found = text.match(/(?:£|\$|€|EGP|USD|GBP|EUR)\s?\d[\d,.]*|\d[\d,.]*\s?(?:EGP|USD|GBP|EUR|LE)\b/gi) ?? []
  const unique: string[] = []
  for (const item of found) {
    const value = item.replace(/\s+/g, ' ').trim()
    if (!unique.includes(value)) unique.push(value)
    if (unique.length >= 8) break
  }
  return unique
}

function linksIn(html: string, base: string): { href: string; text: string }[] {
  const out: { href: string; text: string }[] = []
  const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) && out.length < 400) {
    try {
      const href = new URL(match[1], base).toString()
      out.push({ href, text: textOf(match[2]).toLowerCase() })
    } catch {
      // Ignore malformed links.
    }
  }
  return out
}

function findLink(links: { href: string; text: string }[], words: string[]): string | null {
  for (const link of links) {
    const haystack = `${link.href.toLowerCase()} ${link.text}`
    if (words.some((word) => haystack.includes(word))) return link.href
  }
  return null
}

type PolicyKind = 'terms' | 'shipping' | 'returns' | 'privacy'

interface PolicyPage {
  kind: PolicyKind
  url: string
  /** True when a page we read links to it. */
  linked: boolean
}

interface PolicyFindings {
  /** A terms, shipping or returns page a buyer can reach from a page we read. */
  linked: string | null
  /** Such a page exists, but no page we read links to it. */
  unlinked: string | null
  found: PolicyPage[]
}

const POLICY_WORDS: { kind: PolicyKind; words: string[] }[] = [
  { kind: 'terms', words: ['terms', 'conditions', 't-and-c', 't&c'] },
  { kind: 'shipping', words: ['shipping', 'delivery', 'dispatch', 'postage'] },
  { kind: 'returns', words: ['return', 'refund', 'exchange'] },
  { kind: 'privacy', words: ['privacy', 'gdpr', 'cookie'] },
]

function policyKindOf(value: string): PolicyKind | null {
  const haystack = value.toLowerCase()
  for (const entry of POLICY_WORDS) {
    if (entry.words.some((word) => haystack.includes(word))) return entry.kind
  }
  return null
}

function policyLabel(kind: PolicyKind): string {
  return kind === 'terms' ? 'terms' : kind === 'shipping' ? 'shipping' : kind === 'returns' ? 'returns' : 'privacy'
}

/**
 * A policy page a buyer cannot reach is not the same finding as a policy page
 * that does not exist. The sitemap says which pages exist; the links on the
 * pages we read say which of them a buyer can actually get to.
 */
function findPolicyPages(links: { href: string; text: string }[], sitemapUrls: string[]): PolicyFindings {
  const found: PolicyPage[] = []
  for (const link of links) {
    const kind = policyKindOf(`${link.href} ${link.text}`)
    if (!kind) continue
    if (found.some((page) => page.kind === kind)) continue
    found.push({ kind, url: link.href, linked: true })
  }
  for (const url of sitemapUrls) {
    const kind = policyKindOf(url)
    if (!kind) continue
    if (found.some((page) => page.kind === kind)) continue
    found.push({ kind, url, linked: false })
  }
  const trading = found.filter((page) => page.kind !== 'privacy')
  const linked = trading.find((page) => page.linked) ?? null
  const unlinked = linked ? null : trading[0] ?? null
  return { linked: linked?.url ?? null, unlinked: unlinked?.url ?? null, found }
}

/** What a visitor reads first: the headline, else the search description, else the text. */
function openingOf(html: string, text: string): string {
  const headline = firstMatch(html, [/<h1[^>]*>([\s\S]*?)<\/h1>/i])
  const description = firstMatch(html, [
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i,
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i,
  ])
  const source = headline || description || text
  const flat = source.replace(/\s+/g, ' ').trim()
  return flat.length > 170 ? flat.slice(0, 167).trimEnd() + '...' : flat
}

function plural(count: number, word: string): string {
  return count + ' ' + word + (count === 1 ? '' : 's')
}

/**
 * A second count of the images on a page, written separately from the regex
 * analysePage uses. A client can check a number we print, and a number that
 * turns out wrong costs the report its credit, so the report only prints a
 * count when both counts agree.
 */
function countImages(html: string): { images: number; withoutAlt: number } {
  let images = 0
  let withoutAlt = 0
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    images += 1
    const alt = /\salt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag)
    const value = alt ? alt[1] ?? alt[2] ?? alt[3] ?? '' : ''
    if (value.trim().length === 0) withoutAlt += 1
  }
  return { images, withoutAlt }
}

function analysePage(html: string, url: string, kind: PageResult['kind'], status: number | null): PageResult {
  const text = textOf(html)
  const images = (html.match(/<img\b/gi) ?? []).length
  const imagesWithAlt = (html.match(/<img\b[^>]*\balt=["'][^"']+["']/gi) ?? []).length
  const recount = countImages(html)
  const altCountVerified = recount.images === images && recount.withoutAlt === Math.max(0, images - imagesWithAlt)
  return {
    url,
    kind,
    status,
    title: firstMatch(html, [/<title[^>]*>([\s\S]*?)<\/title>/i, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i]),
    description: firstMatch(html, [
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i,
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i,
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i,
    ]),
    h1: firstMatch(html, [/<h1[^>]*>([\s\S]*?)<\/h1>/i]),
    opening: openingOf(html, text),
    words: text ? text.split(/\s+/).length : 0,
    images,
    imagesWithoutAlt: recount.withoutAlt,
    altCountVerified,
    prices: pricesIn(text),
    hasForm: /<form\b/i.test(html),
    screenshotUrl: null,
  }
}

type BusinessClass = 'restaurant' | 'retail' | 'service' | 'b2b' | 'unknown'

interface ClassReading {
  klass: BusinessClass
  /** The words on the pages that decided it, so the reading can be checked. */
  signals: string[]
}

const CLASS_WORDS: { klass: Exclude<BusinessClass, 'unknown'>; words: string[] }[] = [
  {
    klass: 'restaurant',
    words: ['menu', 'burger', 'pizza', 'sandwich', 'sandos', 'coffee', 'cafe', 'caf\u00e9', 'restaurant', 'kitchen', 'dine-in', 'reservation', 'reserve a table', 'book a table', 'order online', 'branches', 'takeaway', 'breakfast', 'lunch', 'dinner', 'shakes', 'sides', 'fried chicken', 'dessert'],
  },
  {
    klass: 'retail',
    words: ['add to cart', 'shop now', 'basket', 'checkout', 'size guide', 'collection', 'product', 'buy now', 'free delivery', 'returns', 'our store', 'new arrivals'],
  },
  {
    klass: 'service',
    words: ['our services', 'book a consultation', 'appointment', 'clinic', 'agency', 'our team', 'case studies', 'get a quote', 'consultation', 'treatment', 'our work', 'our process'],
  },
  {
    klass: 'b2b',
    words: ['wholesale', 'moq', 'oem', 'manufacturer', 'supplier', 'export', 'distributor', 'trade price', 'lead time', 'fob', 'specification', 'minimum order', 'datasheet'],
  },
]

/**
 * What kind of business the pages describe, read off the words on them before
 * any check runs. A restaurant is not a failed shop, and a print shop is not a
 * restaurant with a missing menu: judging one by the other's checks is how a
 * report tells a client something that is not true. When the pages do not say
 * clearly, the class stays unknown and only the checks that fit any site run.
 */
function classifyBusiness(pages: PageResult[], links: { href: string; text: string }[]): ClassReading {
  const haystack = [
    ...pages.map((page) => `${page.url} ${page.title} ${page.description} ${page.h1} ${page.opening}`),
    ...links.map((link) => link.text),
  ]
    .join(' ')
    .toLowerCase()
  let best: ClassReading = { klass: 'unknown', signals: [] }
  for (const entry of CLASS_WORDS) {
    const signals = entry.words.filter((word) => haystack.includes(word))
    if (signals.length > best.signals.length) best = { klass: entry.klass, signals }
  }
  return best.signals.length >= 3 ? best : { klass: 'unknown', signals: [] }
}

/** The first link whose address or words match, so a check can name the route a buyer takes. */
function linkMatching(links: { href: string; text: string }[], words: string[]): string | null {
  for (const link of links) {
    const haystack = `${link.href.toLowerCase()} ${link.text}`
    if (words.some((word) => haystack.includes(word))) return link.href
  }
  return null
}

function buildChecks(
  pages: PageResult[],
  sitemapFound: boolean,
  robotsFound: boolean,
  policy: PolicyFindings,
  links: { href: string; text: string }[],
): Check[] {
  const home = pages.find((page) => page.kind === 'home')
  const contact = pages.find((page) => page.kind === 'contact')
  const terms = pages.find((page) => page.kind === 'terms')
  const shop = pages.find((page) => page.kind === 'shop')
  const homeUrl = home?.url ?? null
  const homeText = home ? `${home.title} ${home.description} ${home.h1}` : ''
  const staging = /staging|staging site|coming soon|lorem ipsum|under construction|placeholder/i.test(homeText)
  // The business first, the checks second: which checks run, and how their fix
  // reads, depends on what the pages say this business is.
  const reading = classifyBusiness(pages, links)
  const klass = reading.klass
  const isTrading = klass === 'restaurant' || klass === 'retail' || klass === 'b2b'

  const checks: Check[] = []

  checks.push({
    id: 'reachable',
    label: 'The site answers at all',
    state: home && home.status && home.status < 400 ? 'pass' : 'fail',
    detail:
      home && home.status && home.status < 400
        ? `The home page answered ${home.status}.`
        : `The home page did not answer (${home?.status ?? 'no response'}).`,
    evidenceUrl: homeUrl,
    closes: 'Put a working home page in front of buyers before sending anyone a link.',
  })

  checks.push({
    id: 'title',
    label: 'Page title',
    state: !home?.title ? 'fail' : home.title.length < 12 || home.title.length > 70 ? 'fail' : 'pass',
    detail: home?.title ? `"${home.title}" (${home.title.length} characters).` : 'No title tag found.',
    evidenceUrl: homeUrl,
    closes: 'Write a title that names the business and what it sells, in under 70 characters.',
  })

  checks.push({
    id: 'description',
    label: 'Search description',
    state: home?.description ? 'pass' : 'fail',
    detail: home?.description ? `"${home.description.slice(0, 180)}"` : 'No meta description, so search engines write their own.',
    evidenceUrl: homeUrl,
    closes: 'Add a one-sentence description of what you sell and who for.',
  })

  checks.push({
    id: 'headline',
    label: 'A first line a buyer can read',
    state: home?.h1 ? 'pass' : 'fail',
    detail: home?.h1
      ? `"${home.h1.slice(0, 160)}"`
      : 'The page opens without a heading, so the first line a buyer reads does not say what is sold.',
    evidenceUrl: homeUrl,
    closes: 'Open with one sentence naming what is sold and who it is for.',
  })

  checks.push({
    id: 'staging',
    label: 'Whether the live site is a staging build',
    state: home ? (staging ? 'fail' : 'pass') : 'unknown',
    detail: staging
      ? 'The live pages still read as a staging or placeholder build.'
      : 'No staging or placeholder wording on the home page.',
    evidenceUrl: homeUrl,
    closes: 'Move the staging build off the public domain and publish the real trade pages.',
  })

  checks.push({
    id: 'contact',
    label: 'A contact route that works',
    state: contact ? (contact.status && contact.status < 400 && (contact.hasForm || contact.words > 40) ? 'pass' : 'fail') : 'fail',
    detail: contact
      ? contact.hasForm
        ? 'A contact page exists and carries a form.'
        : 'A contact page exists but has no form on it.'
      : 'No contact page found from the home page.',
    evidenceUrl: contact?.url ?? homeUrl,
    closes:
      klass === 'restaurant'
        ? 'A phone number and an order or booking link on every page, not only on a contact page.'
        : 'One contact page with a form and an inbox that answers.',
  })

  const termsIsPolicy = terms ? /privacy|cookie|gdpr/i.test(terms.url) : false
  const policyRead = Boolean(terms && !termsIsPolicy)
  const unlinkedKind = policy.found.find((page) => page.url === policy.unlinked)?.kind ?? null
  const termsLabel =
    klass === 'restaurant'
      ? 'Terms, allergens or privacy'
      : klass === 'retail'
        ? 'Terms, shipping or returns'
        : klass === 'b2b'
          ? 'Terms, lead times or returns'
          : 'Terms or privacy'

  checks.push({
    id: 'terms',
    label: termsLabel,
    state: policyRead || policy.linked ? 'pass' : 'fail',
    detail: policyRead
      ? `Found at ${terms!.url}.`
      : policy.linked
        ? `A policy page is linked from the site at ${policy.linked}.`
        : policy.unlinked
          ? `A ${policyLabel(unlinkedKind ?? 'terms')} page exists at ${policy.unlinked}, but no page read in this scan links to it. The policy is written; the route to it is missing.`
          : 'No terms, shipping or returns page exists: none is linked from the pages read, and the sitemap does not list one.',
    evidenceUrl: terms?.url ?? policy.linked ?? policy.unlinked ?? homeUrl,
    closes: policyRead || policy.linked
      ? klass === 'restaurant'
        ? 'Keep allergens and terms on the page a buyer reads before ordering.'
        : 'Keep terms, lead times and shipping on the page a buyer reads before enquiring.'
      : policy.unlinked
        ? 'Link the existing policy page from the footer of every page, where a buyer looks for it.'
        : klass === 'restaurant'
          ? 'Publish allergens, terms and the privacy note a buyer checks before ordering.'
          : 'Publish terms, lead times and shipping, so a buyer can quote you internally.',
  })

  if (klass === 'restaurant') {
    // A restaurant is shopped through a menu, an order route and a branch, not
    // through a product catalogue. The catalogue check would fail a business
    // that has no reason to own one.
    const menuUrl = linkMatching(links, ['menu', 'our-menu', 'dishes'])
    const menuPage = pages.find((page) => /menu|dishes/i.test(`${page.url} ${page.title}`))
    const orderUrl = linkMatching(links, ['order', 'reserve', 'book a table', 'whatsapp', 'tel:'])
    checks.push({
      id: 'menu',
      label: 'A menu a buyer can read',
      state: menuPage ? (menuPage.prices.length > 0 ? 'pass' : 'fail') : menuUrl ? 'unknown' : 'fail',
      detail: menuPage
        ? menuPage.prices.length > 0
          ? `${plural(menuPage.prices.length, 'price')} on the menu page, first: ${menuPage.prices.slice(0, 4).join(', ')}.`
          : 'The menu page carries no price next to the dishes.'
        : menuUrl
          ? `A menu is linked at ${menuUrl}, but this pass did not read it, so it is not judged here.`
          : 'No menu page is linked from the pages read.',
      evidenceUrl: menuPage?.url ?? menuUrl ?? homeUrl,
      closes: 'Put the menu on one page with the dish names and a price beside each, linked from the top of the home page.',
    })
    checks.push({
      id: 'order',
      label: 'An order or booking route',
      state: orderUrl ? 'pass' : 'fail',
      detail: orderUrl ? `An order or booking route is linked at ${orderUrl}.` : 'No order, booking or phone route is linked from the pages read.',
      evidenceUrl: orderUrl ?? homeUrl,
      closes: 'Put one order button where a buyer first meets the page, and keep a phone number beside it.',
    })
  } else if (klass === 'service') {
    const servicesUrl = linkMatching(links, ['service', 'what-we-do', 'treatments', 'solutions'])
    checks.push({
      id: 'services',
      label: 'A page naming what is sold',
      state: servicesUrl ? 'pass' : 'fail',
      detail: servicesUrl ? `A services page is linked at ${servicesUrl}.` : 'No page naming the services is linked from the pages read.',
      evidenceUrl: servicesUrl ?? homeUrl,
      closes: 'One page naming each service, who it is for and what it starts at.',
    })
  } else {
    checks.push({
      id: 'catalogue',
      label: klass === 'b2b' ? 'A catalogue with products' : 'A page listing what is sold',
      state: shop ? (shop.status && shop.status < 400 && shop.words > 60 ? 'pass' : 'fail') : 'fail',
      detail: shop
        ? `${shop.words} words on the catalogue page, ${plural(shop.prices.length, 'price')} visible.`
        : klass === 'b2b'
          ? 'No catalogue page is linked from the pages read.'
          : 'No page listing products is linked from the pages read.',
      evidenceUrl: shop?.url ?? homeUrl,
      closes:
        klass === 'b2b'
          ? 'One page per product family with size, finish, MOQ and lead time.'
          : klass === 'retail'
            ? 'One page per product with a photo, the sizes and colours, and the price.'
            : 'Put what you sell on one page, in enough detail to choose from.',
    })
  }

  const menuPrices = pages.find((page) => /menu|dishes/i.test(`${page.url} ${page.title}`))?.prices ?? []
  const priceSource = klass === 'restaurant' ? menuPrices : home?.prices ?? []
  checks.push({
    id: 'prices',
    label: 'Whether prices are visible',
    state: home ? (priceSource.length > 0 ? 'pass' : isTrading ? 'fail' : 'unknown') : 'unknown',
    detail:
      priceSource.length > 0
        ? `Prices visible: ${priceSource.slice(0, 5).join(', ')}.`
        : klass === 'restaurant'
          ? 'No price is visible next to a dish on the pages read.'
          : 'No prices visible on the home page.',
    evidenceUrl: homeUrl,
    closes:
      klass === 'b2b'
        ? 'Show a trade price or an FOB ladder, not only retail prices.'
        : klass === 'retail'
          ? 'Put the price beside each product, including what delivery adds.'
          : klass === 'restaurant'
            ? 'Put a price beside every dish on the menu page.'
            : 'Show what the work costs, or what it starts at.',
  })

  checks.push({
    id: 'alt',
    label: 'Images a buyer or a search engine can read',
    state: home ? (home.imagesWithoutAlt > 0 ? 'fail' : 'pass') : 'unknown',
    detail: home
      ? home.imagesWithoutAlt === 0
        ? `Every one of the ${home.images} images on the home page carries alt text.`
        : home.altCountVerified
          ? `${home.imagesWithoutAlt} of ${home.images} images on the home page have no alt text.`
          : 'The home page has images without alt text. The exact count could not be verified, so this report does not print one.'
      : 'No home page to inspect.',
    evidenceUrl: homeUrl,
    closes: 'Describe each image in its alt text, in the words a buyer would use.',
  })

  checks.push({
    id: 'sitemap',
    label: 'A sitemap search engines can read',
    state: sitemapFound ? 'pass' : 'fail',
    detail: sitemapFound ? 'sitemap.xml answered.' : 'No sitemap.xml found.',
    evidenceUrl: homeUrl ? new URL('/sitemap.xml', homeUrl).toString() : null,
    closes: 'Generate a sitemap so new pages get indexed.',
  })

  checks.push({
    id: 'robots',
    label: 'Robots rules',
    state: robotsFound ? 'pass' : 'unknown',
    detail: robotsFound ? 'robots.txt answered.' : 'No robots.txt found.',
    evidenceUrl: homeUrl ? new URL('/robots.txt', homeUrl).toString() : null,
    closes: 'Publish a robots.txt that does not block the pages you want found.',
  })

  return checks
}

const REPORT_RULES = `

RULES FOR THIS REPORT

1. One defect is one finding. If the same problem shows up twice, or two findings end in the same fix, write it once and keep both pieces of evidence in that one item. A client who reads the same defect twice reads padding.
2. Use a number only when a mechanical check gives it, and only for the page that check names. Never write a count for a page the checks do not cover, and never work one out yourself.
3. Terms, shipping and returns: when the checks say a policy page exists but is not linked, the finding is that the route is missing, not that the policy is missing. Its priority is high at most, never critical. It is critical only when no such page exists at all.
4. When a check says a count could not be verified, say what could not be confirmed instead of printing a figure.
5. A finding opens with what was observed, never with a label for it. Write "The home page opens with a product grid and no sentence saying what is sold", not "No headline or clear first line - ...". Never open with a category name, a colon heading or a dash between a label and the sentence.`

/** What a failed check costs the buyer, in one sentence. Written per check so the
 *  deterministic report reads like an inspection, and deliberately modest: it
 *  describes what the buyer cannot do or find, never how they feel. */
const BUYER_COST: Record<string, string> = {
  reachable:
    'A buyer who cannot load the page has no second chance at it: whatever the business sells, this is the whole first impression.',
  title:
    'The title is what a buyer reads in a browser tab, a bookmark and a search result, so the business is unnamed in the three places it is most often met.',
  description:
    'The description is the line a search result shows under the name, so a buyer choosing between results has nothing to compare but the name.',
  headline:
    'The first thing a buyer meets is not a statement of what is sold, so the page has to work harder to keep them reading.',
  staging:
    'Placeholder wording on a live page tells a buyer the site is unfinished, and a buyer who thinks the shop is not open does not order.',
  contact:
    'A buyer with a question and no way to ask it either leaves or guesses, and both cost the sale.',
  terms:
    'Terms, shipping and returns are what a buyer checks before paying, and a buyer who cannot find them has to decide without them.',
  catalogue:
    'Without a catalogue the site cannot be shopped, only read.',
  prices:
    'A buyer who cannot see a price has to ask for it, and most will not.',
  alt:
    'An image with no text behind it is invisible to a search engine and unreadable to a screen reader, so part of the page reaches neither.',
  sitemap:
    'A sitemap is how a search engine finds pages that are not linked from the home page, so those pages wait longer to be found.',
  robots:
    'Robots rules decide what a search engine may read, and a rule that blocks too much keeps the pages out of results.',
  menu:
    'A buyer who cannot see the menu cannot decide, and a restaurant that hides it asks them to walk in and hope.',
  order:
    'An order or booking route is how a restaurant takes money without a phone call, and a buyer who has to hunt for one usually stops.',
  services:
    'A page that does not name the services leaves a buyer guessing whether the business does the thing they came for.',
  default: 'The check failed, so the thing it tests is not there for a buyer to use.',
}

/** How much a failed check usually costs. The scanner knows the mechanism; it
 *  does not know this business, so nothing here is ever critical. */
const CHECK_PRIORITY: Record<string, string> = {
  reachable: 'critical',
  catalogue: 'high',
  menu: 'high',
  order: 'high',
  services: 'high',
  prices: 'high',
  contact: 'high',
  headline: 'high',
  terms: 'high',
  staging: 'high',
  title: 'medium',
  description: 'medium',
  alt: 'medium',
  sitemap: 'low',
  robots: 'low',
}

/** One sentence, capitalised, ending in a full stop, with any scanner shorthand
 *  ("No H1:", "Priority:") taken off the front: that is our label, not a
 *  sentence a client reads. */
function asSentence(text: string): string {
  const clean = (text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[A-Za-z0-9 ]{1,20}:\s*(?=[a-z])/, '')
  if (!clean) return ''
  const capitalised = clean.charAt(0).toUpperCase() + clean.slice(1)
  return /[.!?]$/.test(capitalised) ? capitalised : `${capitalised}.`
}

interface ReadingPayload {
  url: string
  pages: PageResult[]
  excerpts: { url: string; text: string }[]
  checks: Check[]
  context: string
  documents: { filename?: string; excerpt?: string }[]
}

const STRICT_SUFFIX = '\n\nReturn one JSON object and nothing else: no prose before or after it, no markdown fence, no trailing commas. The object must carry the keys business, buyerView, gaps and actions.'

async function callModel(
  model: string,
  apiKey: string,
  payload: ReadingPayload,
  timeoutMs = MODEL_CALL_MS,
  provider: 'groq' | 'openrouter' = 'openrouter',
): Promise<{ analysis: ModelAnalysis | null; note: string; repaired: boolean }> {
  const system = SYSTEM_PROMPT + REPORT_RULES + STRICT_SUFFIX

  const pageFacts = payload.pages.map((page) => ({
    url: page.url,
    kind: page.kind,
    status: page.status,
    title: page.title,
    description: page.description,
    h1: page.h1,
    opening: page.opening,
    words: page.words,
    imagesWithoutAlt: page.imagesWithoutAlt,
    altCountVerified: page.altCountVerified,
    prices: page.prices,
    hasForm: page.hasForm,
  }))

  const user = JSON.stringify({
    url: payload.url,
    contextFromOwner: payload.context || null,
    pages: pageFacts,
    mechanicalChecks: payload.checks.map((check) => ({ label: check.label, state: check.state, detail: check.detail })),
    pageExcerpts: payload.excerpts,
    uploadedDocuments: payload.documents.slice(0, 3).map((doc) => ({ filename: doc.filename, excerpt: (doc.excerpt ?? '').slice(0, 2500) })),
  })

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.max(8_000, timeoutMs))
  try {
    const endpoint =
      provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions'
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://ahmedbagoury.github.io/grometrix/'
      headers['X-Title'] = 'GROMETRIX site scan'
    }
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 3600,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    if (!response.ok) {
      const detail = await response.text()
      return { analysis: null, note: `The model answered ${response.status}: ${detail.slice(0, 200)}`, repaired: false }
    }
    const body = await response.json()
    const text: string = body?.choices?.[0]?.message?.content ?? ''
    const parsed = parseAnalysis(text)
    if (!parsed.analysis) {
      const glimpse = (text || '').replace(/\s+/g, ' ').slice(0, 180)
      return {
        analysis: null,
        note: `The model answered with something that was not JSON (${(text || '').length} chars: ${glimpse})`,
        repaired: false,
      }
    }
    return { analysis: parsed.analysis, note: '', repaired: parsed.repaired }
  } catch (error) {
    return { analysis: null, note: error instanceof Error ? error.message : 'The model call failed.', repaired: false }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * A reading that comes back empty, truncated or unparseable is a failed reading:
 * it cannot be shipped under the client's name. Free models fail in two ways,
 * an upstream rate limit or an answer that is prose instead of JSON. Retrying the
 * same model only repeats its rate limit, so the chain gives each distinct free
 * model one attempt and stops at the first usable reading.
 */
const FALLBACK_MODELS = [
  'google/gemma-4-26b-a4b-it:free',
  'meta/muse-ember-1.1:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'recursive/flint-v1.1:free',
  'nvidia/nemotron-3.5-lightning:free',
]

/** Groq is the first choice: its own free tier, separate from the OpenRouter
 *  daily cap, so a spent OpenRouter quota no longer means no reading. */
const GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']

/** How long the whole reading may take before the report falls back to checks only. */
/** The free tiers answer 429 with the reason inside the body. Reading it is how a
 *  scan knows the difference between "this model is busy" and "the day's quota is
 *  gone", which are two different things to tell a client. */
function quotaOf(note: string): { limited: boolean; reset: string | null; detail: string } {
  const text = note ?? ''
  const limited = /429|rate limit|quota|tokens per day|TPD/i.test(text)
  const reset = /try again in ([0-9hms\.]+)/i.exec(text)?.[1] ?? null
  const detail = text.replace(/^The model answered \d+:\s*/i, '').slice(0, 200)
  return { limited, reset, detail }
}

const READING_BUDGET_MS = 75_000

/** One model call may not take longer than this, so a silent model cannot eat the budget.
 *  A free model that has to read six pages needs more than twelve seconds. */
const MODEL_CALL_MS = 30_000

/** A finding that opens with our label instead of an observation is a failed
 *  reading: it is the taxonomy leaking into a sentence a client reads. */
function opensWithObservation(text: string): boolean {
  const first = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!first) return false
  if (/^(problem|issue|finding|gap|priority)\s*:/i.test(first)) return false
  // "No headline or clear first line - the page opens..." is a label, not a sentence.
  if (/^[^-\u2013:]{2,70}\s[-\u2013]\s/.test(first)) return false
  return true
}

function usableAnalysis(analysis: ModelAnalysis | null): boolean {
  if (!analysis) return false
  const gaps = Array.isArray(analysis.gaps) ? analysis.gaps : []
  const buyer = Array.isArray(analysis.buyerView) ? analysis.buyerView : []
  const business = analysis.business && typeof analysis.business === 'object'
  if (!business || gaps.length + buyer.length < 3) return false
  const labelled = [...gaps, ...buyer].filter(
    (item) => item && typeof item.gap === 'string' && !opensWithObservation(item.gap),
  )
  const labelledBuyer = buyer.filter((item) => item && typeof item.text === 'string' && !opensWithObservation(item.text))
  return labelled.length === 0 && labelledBuyer.length === 0
}

interface ReadingAttempt {
  provider: string
  model: string
  attempt: number
  ok: boolean
  repaired: boolean
  note: string
}

interface ChainEntry {
  provider: 'groq' | 'openrouter'
  model: string
}

async function readReport(
  entries: ChainEntry[],
  keys: { groq: string; openrouter: string },
  payload: ReadingPayload,
): Promise<{ analysis: ModelAnalysis | null; model: string; attempts: number; rescued: number; log: ReadingAttempt[] }> {
  const log: ReadingAttempt[] = []
  const seen = new Set<string>()
  const chain = entries.filter((entry) => {
    const key = `${entry.provider}:${entry.model}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const started = Date.now()
  let rescued = 0
  for (const entry of chain) {
    const key = entry.provider === 'groq' ? keys.groq : keys.openrouter
    // Twice per model: a free model answers nothing often enough that one
    // timeout is not evidence the model is unavailable. A quota refusal is the
    // one failure not worth repeating - the day is used up, not the minute.
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const left = READING_BUDGET_MS - (Date.now() - started)
      if (left < 6_000) {
        log.push({ provider: entry.provider, model: entry.model, attempt, ok: false, repaired: false, note: 'the reading ran out of time' })
        return { analysis: null, model: chain.length > 0 ? chain[0].model : '', attempts: log.length, rescued, log }
      }
      const result = await callModel(entry.model, key, payload, Math.min(left, MODEL_CALL_MS), entry.provider)
      const ok = usableAnalysis(result.analysis)
      const note = ok ? '' : result.note || 'the answer was not usable JSON'
      if (ok && result.repaired) rescued += 1
      log.push({
        provider: entry.provider,
        model: entry.model,
        attempt,
        ok,
        repaired: result.repaired,
        note,
      })
      if (ok) return { analysis: result.analysis, model: entry.model, attempts: log.length, rescued, log }
      if (quotaOf(note).limited) break
    }
  }
  return { analysis: null, model: chain.length > 0 ? chain[0].model : '', attempts: log.length, rescued, log }
}

/** The first complete {...} in an answer, ignoring braces that sit inside strings. */
function firstJsonObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return null
}

/** A model that writes a paragraph inside a JSON string leaves raw newlines behind. */
function escapeControlChars(text: string): string {
  let out = ''
  let inString = false
  let escaped = false
  for (const ch of text) {
    if (inString) {
      if (escaped) {
        out += ch
        escaped = false
        continue
      }
      if (ch === '\\') {
        out += ch
        escaped = true
        continue
      }
      if (ch === '"') {
        out += ch
        inString = false
        continue
      }
      if (ch === '\n') {
        out += '\\n'
        continue
      }
      if (ch === '\r') continue
      if (ch === '\t') {
        out += '\\t'
        continue
      }
      out += ch
      continue
    }
    if (ch === '"') inString = true
    out += ch
  }
  return out
}

/** Close the brackets a truncated answer never closed, dropping the half-written tail. */
function closeOpenJson(text: string): string | null {
  const stack: string[] = []
  let inString = false
  let escaped = false
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') stack.push('}')
    else if (ch === '[') stack.push(']')
    else if (ch === '}' || ch === ']') stack.pop()
  }
  if (stack.length === 0 && !inString) return null
  let out = text
  if (inString) out += '"'
  out = out.replace(/,\s*$/, '')
  out = out.replace(/,?\s*"[^"\\]*"\s*:\s*$/, '')
  out = out.replace(/,\s*$/, '')
  while (stack.length > 0) out += stack.pop()
  return out
}

/** Models wrap JSON in a fence, add a sentence around it, or cut it short. */
function parseAnalysis(text: string): { analysis: ModelAnalysis | null; repaired: boolean } {
  const raw = (text || '').trim()
  if (!raw) return { analysis: null, repaired: false }
  try {
    const direct = JSON.parse(raw) as ModelAnalysis
    if (direct && typeof direct === 'object') return { analysis: direct, repaired: false }
  } catch {
    // Fall through to the repair pass.
  }
  let body = raw.replace(/\uFEFF/g, '')
  const fenced = body.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) body = fenced[1]
  const object = firstJsonObject(body)
  if (object) body = object
  body = body.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'")
  body = escapeControlChars(body)
  body = body.replace(/,\s*([}\]])/g, '$1')
  const shapes = [body]
  const closed = closeOpenJson(body)
  if (closed) shapes.push(closed.replace(/,\s*([}\]])/g, '$1'))
  for (const shape of shapes) {
    try {
      const parsed = JSON.parse(shape) as ModelAnalysis
      if (parsed && typeof parsed === 'object') return { analysis: parsed, repaired: true }
    } catch {
      // Try the next shape.
    }
  }
  return { analysis: null, repaired: false }
}

/** A real render of one page, from whichever renderer answers.
 *
 *  Order: Microlink (best fidelity, small free daily cap), then WordPress
 *  mShots (no key), then thum.io. A renderer that answers with a bot check, a
 *  "generating" placeholder or an error is not evidence, so it is skipped and
 *  the page keeps no screenshot; the report then says the screenshot did not
 *  render rather than showing a picture that is not the page. */
async function renderPage(pageUrl: string): Promise<string | null> {
  const microlink = await renderViaMicrolink(pageUrl)
  if (microlink) return microlink
  const mshots = await renderViaMshots(pageUrl)
  if (mshots) return mshots
  return renderViaThumIo(pageUrl)
}

/** Microlink: the cleanest render, but it rate-limits and answers ERATE when
 *  the day's allowance is gone, which is not an error we can retry past. */
async function renderViaMicrolink(pageUrl: string): Promise<string | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20_000)
    try {
      const response = await fetch(
        `https://api.microlink.io/?url=${encodeURIComponent(pageUrl)}&screenshot=true&meta=false`,
        { signal: controller.signal },
      )
      if (response.ok) {
        const body = await response.json()
        const shot = body?.data?.screenshot?.url
        if (typeof shot === 'string' && shot.startsWith('https://')) return shot
      }
    } catch {
      // Try once more, then let the next renderer have it.
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

/** WordPress mShots: no key, but it answers with a small gif while it works and
 *  only becomes the page a few seconds later, so ask again until the answer is
 *  a real render. The same URL is then the screenshot: mShots keeps the render. */
async function renderViaMshots(pageUrl: string): Promise<string | null> {
  const url = `https://s0.wp.com/mshots/v1/${encodeURIComponent(pageUrl)}?w=1200`
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20_000)
    try {
      const response = await fetch(url, { signal: controller.signal })
      if (response.ok) {
        const type = response.headers.get('content-type') ?? ''
        const size = (await response.arrayBuffer()).byteLength
        if (type.includes('image/jpeg') && size > 20_000) return url
      }
    } catch {
      // Ask again below.
    } finally {
      clearTimeout(timer)
    }
    await new Promise((resolve) => setTimeout(resolve, 4_000))
  }
  return null
}

/** thum.io: last resort. It often answers with the site's "Checking your
 *  browser" screen instead of the page, which is not evidence, so a render is
 *  only accepted when the image is large enough to be a real page rather than
 *  that near-empty interstitial. */
async function renderViaThumIo(pageUrl: string): Promise<string | null> {
  const url = `https://image.thum.io/get/width/1200/crop/900/noanimate/${pageUrl}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25_000)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (response.ok) {
      const type = response.headers.get('content-type') ?? ''
      const size = (await response.arrayBuffer()).byteLength
      if ((type.includes('image/png') || type.includes('image/jpeg')) && size > 60_000) return url
    }
  } catch {
    // No render from this one either.
  } finally {
    clearTimeout(timer)
  }
  return null
}

/** One plain sentence for what a visitor meets on this page. Never a verdict. */
function pageWalk(page: PageResult): string {
  const name =
    page.kind === 'home'
      ? 'The home page'
      : page.kind === 'about'
        ? 'The about page'
        : page.kind === 'shop'
          ? 'The catalogue page'
          : page.kind === 'contact'
            ? 'The contact page'
            : page.kind === 'terms'
              ? 'The policy page'
              : 'A further page'
  const said = page.opening ? `opens with "${page.opening}"` : 'has no readable words at the top'
  const extras: string[] = []
  if (page.kind === 'home' && page.prices.length > 0) {
    extras.push(`shows ${plural(page.prices.length, 'price')}, the first ${page.prices[0]}`)
  }
  if (page.kind === 'shop') extras.push(`${plural(page.images, 'image')} over ${plural(page.words, 'word')}`)
  if (page.kind === 'contact') extras.push(page.hasForm ? 'carries a form' : 'has no form to fill in')
  if (extras.length === 0) return `${name} ${said}.`
  return `${name} ${said}, and ${extras.join('; ')}.`
}

interface ModelAnalysis {
  business?: { name?: string; whatItIs?: string; audience?: string }
  buyerView?: { text?: string; sourceUrl?: string; quote?: string }[]
  gaps?: { gap?: string; closes?: string; sourceUrl?: string; quote?: string }[]
  actions?: { text?: string; sourceUrl?: string }[]
}

function clean(value: unknown, limit = 400): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : ''
}

function knownUrl(candidate: unknown, allowed: string[]): string | null {
  const value = clean(candidate, 500)
  if (!value) return null
  return allowed.includes(value) ? value : null
}

/** The currency a page's prices are written in, when they name one. */
function currencyOf(prices: string[]): string | null {
  const found = new Set<string>()
  for (const price of prices) {
    for (const match of price.matchAll(/\b(EGP|USD|EUR|GBP|SAR|AED|KWD|QAR|MAD|JOD)\b/gi)) found.add(match[1].toUpperCase())
  }
  return found.size === 1 ? [...found][0] : found.size > 1 ? [...found].sort().join(' / ') : null
}

async function measureComparator(raw: string, readAt: string): Promise<ComparatorReading | null> {
  const target = normaliseUrl(raw)
  if (!target) return null
  const homeFetch = await fetchPage(target.toString())
  if (!homeFetch.text) {
    return {
      url: target.toString(),
      finalUrl: target.toString(),
      businessName: target.hostname,
      readAt,
      reached: false,
      error: homeFetch.error ?? 'no response',
      currency: null,
      prices: [],
      checks: [],
    }
  }
  const home = analysePage(homeFetch.text, homeFetch.finalUrl, 'home', homeFetch.status)
  const links = linksIn(homeFetch.text, homeFetch.finalUrl)
  // A restaurant is shopped through its menu, so the menu is one of the pages
  // read rather than a link the report only mentions.
  const wantsMenu = classifyBusiness([home], links).klass === 'restaurant'
  const wanted: { kind: PageResult['kind']; url: string | null }[] = [
    ...(wantsMenu ? [{ kind: 'menu' as PageResult['kind'], url: findLink(links, ['menu', 'our-menu', 'dishes']) }] : []),
    { kind: 'about', url: findLink(links, ['about', 'story', 'who-we-are', 'company']) },
    { kind: 'shop', url: findLink(links, ['shop', 'product', 'catalog', 'collection', 'store']) },
    { kind: 'contact', url: findLink(links, ['contact', 'enquir', 'inquir', 'get-in-touch']) },
    {
      kind: 'terms',
      url:
        findLink(links, ['terms', 'conditions']) ??
        findLink(links, ['shipping', 'delivery']) ??
        findLink(links, ['return', 'refund']) ??
        findLink(links, ['privacy']),
    },
  ]
  const pages: PageResult[] = [home]
  const allLinks: { href: string; text: string }[] = [...links]
  for (const candidate of wanted) {
    if (!candidate.url || pages.some((page) => page.url === candidate.url)) continue
    const fetched = await fetchPage(candidate.url)
    if (!fetched.text) continue
    pages.push(analysePage(fetched.text, fetched.finalUrl, candidate.kind, fetched.status))
    allLinks.push(...linksIn(fetched.text, fetched.finalUrl))
  }
  const origin = new URL(homeFetch.finalUrl || target.toString()).origin
  const sitemap = await fetchPage(new URL('/sitemap.xml', origin).toString())
  const robots = await fetchPage(new URL('/robots.txt', origin).toString())
  const sitemapAnswered = (sitemap.status ?? 0) > 0 && (sitemap.status ?? 500) < 400
  const sitemapUrls = sitemap.text
    ? (sitemap.text.match(/<loc>[^<]+<\/loc>/gi) ?? []).map((tag) => tag.replace(/<\/?loc>/gi, '').trim()).slice(0, 500)
    : []
  const policy = findPolicyPages(allLinks, sitemapUrls)
  const checks = buildChecks(pages, sitemapAnswered, (robots.status ?? 0) > 0 && (robots.status ?? 500) < 400, policy, allLinks)

  // The comparator set is measured with the same checks, at the same time, so a
  // row in the table means the same thing on both sides of it.
  const comparatorReadAt = new Date().toISOString()
  const competitors: ComparatorReading[] = []
  for (const raw of (body.comparators ?? []).slice(0, 3)) {
    const measured = await measureComparator(raw, comparatorReadAt)
    if (measured) competitors.push(measured)
  }
  const prices = pages.flatMap((page) => page.prices)
  return {
    url: target.toString(),
    finalUrl: homeFetch.finalUrl,
    businessName: home.title || target.hostname,
    readAt,
    reached: true,
    currency: currencyOf(prices),
    prices: prices.slice(0, 6),
    checks: checks.map((check) => ({
      id: check.id,
      label: check.label,
      state: check.state,
      detail: check.detail,
      evidenceUrl: check.evidenceUrl ?? null,
    })),
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  let body: ScanRequest
  try {
    body = (await request.json()) as ScanRequest
  } catch {
    return json({ error: 'Send JSON.' }, 400)
  }

  const target = normaliseUrl(body.url ?? '')
  if (!target) return json({ error: 'That does not look like a website address.' }, 400)

  const origin = target.origin
  const homeFetch = await fetchPage(target.toString())
  if (!homeFetch.text) {
    return json(
      {
        url: target.toString(),
        error:
          homeFetch.error === 'The operation was aborted.'
            ? 'The site did not answer in time.'
            : `The site did not answer (${homeFetch.error ?? 'no response'}).`,
        checks: [],
        pages: [],
      },
      200,
    )
  }

  const home = analysePage(homeFetch.text, homeFetch.finalUrl, 'home', homeFetch.status)
  const links = linksIn(homeFetch.text, homeFetch.finalUrl)
  // A restaurant is shopped through its menu, so the menu is one of the pages
  // read rather than a link the report only mentions.
  const wantsMenu = classifyBusiness([home], links).klass === 'restaurant'
  const wanted: { kind: PageResult['kind']; url: string | null }[] = [
    ...(wantsMenu ? [{ kind: 'menu' as PageResult['kind'], url: findLink(links, ['menu', 'our-menu', 'dishes']) }] : []),
    { kind: 'about', url: findLink(links, ['about', 'story', 'who-we-are', 'company']) },
    { kind: 'shop', url: findLink(links, ['shop', 'product', 'catalog', 'collection', 'store']) },
    { kind: 'contact', url: findLink(links, ['contact', 'enquir', 'inquir', 'get-in-touch']) },
    {
      kind: 'terms',
      url:
        findLink(links, ['terms', 'conditions']) ??
        findLink(links, ['shipping', 'delivery']) ??
        findLink(links, ['return', 'refund']) ??
        findLink(links, ['privacy']),
    },
  ]

  const extraLinks = (body.links ?? [])
    .map((link) => normaliseUrl(link))
    .filter((link): link is URL => link !== null)
    .slice(0, 3)
    .map((link) => ({ kind: 'extra' as const, url: link.toString() }))

  const pages: PageResult[] = [home]
  // 800 characters a page, not 2000: the free tier meters tokens per minute, and
  // a request that carries the whole page is refused before the model reads it.
  // How much of each page the model reads. The free tier meters tokens per
  // minute (8,000 in), so the budget goes where a finding comes from: the home
  // page carries the headline and the offer, a menu or shop page carries the
  // products, and a policy page only has to prove it exists.
  const excerptBudget = (kind: string): number =>
    kind === 'home' ? 1400 : kind === 'menu' || kind === 'shop' ? 900 : 400
  const excerpts: { url: string; text: string }[] = [{ url: home.url, text: textOf(homeFetch.text).slice(0, excerptBudget('home')) }]
  // The words each page actually carries, kept so a quotation can be checked
  // against the page instead of taken on trust from the writer.
  const pageTexts: Record<string, string> = { [home.url]: textOf(homeFetch.text) }
  // Every link on every page read, so a policy page a buyer can reach from the
  // footer is known even when it is not the page we happened to read.
  const allLinks: { href: string; text: string }[] = [...links]

  for (const candidate of [...wanted, ...extraLinks]) {
    if (!candidate.url || pages.some((page) => page.url === candidate.url)) continue
    const fetched = await fetchPage(candidate.url)
    if (!fetched.text) {
      pages.push({
        url: candidate.url,
        kind: candidate.kind,
        status: fetched.status,
        title: '',
        description: '',
        h1: '',
        words: 0,
        images: 0,
        imagesWithoutAlt: 0,
        altCountVerified: false,
        prices: [],
        hasForm: false,
        screenshotUrl: null,
        error: fetched.error ?? 'no response',
      })
      continue
    }
    pages.push(analysePage(fetched.text, fetched.finalUrl, candidate.kind, fetched.status))
    excerpts.push({ url: fetched.finalUrl, text: textOf(fetched.text).slice(0, excerptBudget(candidate.kind)) })
    pageTexts[fetched.finalUrl] = textOf(fetched.text)
    allLinks.push(...linksIn(fetched.text, fetched.finalUrl))
  }

  // A real render of each page that answered, so a finding can show the page it
  // cites. Microlink renders the live page; thum.io is the fallback. Neither is a
  // mockup, and a page whose render does not come back stays null so the report
  // can say the screenshot did not render.
  // One at a time: the render service rate-limits parallel requests and answers
  // some of them with nothing, which would lose the page a finding cites.
  for (const page of pages) {
    if (page.status === null || page.status >= 400) continue
    page.screenshotUrl = await renderPage(page.url)
    await new Promise((resolve) => setTimeout(resolve, 400))
  }

  const sitemap = await fetchPage(new URL('/sitemap.xml', origin).toString())
  const robots = await fetchPage(new URL('/robots.txt', origin).toString())
  const sitemapAnswered = (sitemap.status ?? 0) > 0 && (sitemap.status ?? 500) < 400
  const sitemapUrls = sitemap.text
    ? (sitemap.text.match(/<loc>[^<]+<\/loc>/gi) ?? []).map((tag) => tag.replace(/<\/?loc>/gi, '').trim()).slice(0, 500)
    : []
  const policy = findPolicyPages(allLinks, sitemapUrls)
  const checks = buildChecks(pages, sitemapAnswered, (robots.status ?? 0) > 0 && (robots.status ?? 500) < 400, policy, allLinks)

  // The comparator set is measured with the same checks, at the same time, so a
  // row in the table means the same thing on both sides of it.
  const comparatorReadAt = new Date().toISOString()
  const competitors: ComparatorReading[] = []
  for (const raw of (body.comparators ?? []).slice(0, 3)) {
    const measured = await measureComparator(raw, comparatorReadAt)
    if (measured) competitors.push(measured)
  }

  // The key must be one clean token: a stray space or line break inside it
  // makes the Authorization header invalid and OpenRouter answers 401.
  const apiKey = (Deno.env.get('OPENROUTER_API_KEY') ?? '').replace(/\s+/g, '')
  const groqKey = (Deno.env.get('GROQ_API_KEY') ?? '').replace(/\s+/g, '')
  // A model list is the one thing worth asking a provider directly: it says
  // which models this account may actually call, without spending a reading.
  if (body.probe === 'models') {
    const probe: Record<string, unknown> = { groq: groqKey ? 'asked' : 'no key' }
    if (groqKey) {
      const response = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${groqKey}` },
      })
      probe.groqStatus = response.status
      if (response.ok) {
        const list = (await response.json()) as { data?: { id: string }[] }
        probe.groq = (list.data ?? []).map((entry) => entry.id)
      } else {
        probe.groq = (await response.text()).slice(0, 200)
      }
    }
    return json(probe)
  }
  const defaultModel = (Deno.env.get('OPENROUTER_MODEL') ?? DEFAULT_MODEL).trim()
  // A caller may pick another model, but only a free one: this project runs on
  // free plans only, and a typo must not route a request to a paid model.
  const model = isFreeModelId(body.model) ? (body.model ?? '').trim() : defaultModel
  const allowedUrls = pages.map((page) => page.url)

  let business: { name: string; whatItIs: string; audience: string } | null = null
  let buyerView: { text: string; sourceUrl: string | null; quote: string }[] = []
  let gaps: { gap: string; closes: string; sourceUrl: string | null; quote: string }[] = []
  let actions: { order: number; text: string; sourceUrl: string | null }[] = []
  let modelNote = ''
  let readingModel = ''
  let readingAttempts = 0
  let readingRescued = 0
  let readingLog: ReadingAttempt[] = []

  // Deterministic mode: the whole report is composed from what the scanner
  // measured, with no model in the path. It is the version that cannot fail,
  // and the one to run when a written reading is not wanted or not available.
  const deterministic = body.deterministic === true
  if ((apiKey || groqKey) && !deterministic) {
    const chain: ChainEntry[] = [
      ...(groqKey ? GROQ_MODELS.map((candidate) => ({ provider: 'groq' as const, model: candidate })) : []),
      { provider: 'openrouter' as const, model },
      ...FALLBACK_MODELS.filter((candidate) => candidate !== model).map((candidate) => ({
        provider: 'openrouter' as const,
        model: candidate,
      })),
    ]
    const reading = await readReport(
      chain,
      { groq: groqKey, openrouter: apiKey },
      {
        url: target.toString(),
        pages,
        excerpts,
        checks,
        context: body.context ?? '',
        documents: body.documents ?? [],
      },
    )
    readingModel = reading.model
    readingAttempts = reading.attempts
    readingRescued = reading.rescued
    readingLog = reading.log
    const result = {
      analysis: reading.analysis,
      note: reading.log.length > 0 ? reading.log[reading.log.length - 1].note : '',
    }
    if (result.analysis) {
      const analysis = result.analysis
      business = {
        name: clean(analysis.business?.name, 120) || home.title || target.hostname,
        whatItIs: clean(analysis.business?.whatItIs, 700),
        audience: clean(analysis.business?.audience, 700),
      }
      buyerView = (analysis.buyerView ?? [])
        .slice(0, 8)
        .map((item) => ({
          text: clean(item.text, 400),
          sourceUrl: knownUrl(item.sourceUrl, allowedUrls),
          quote: clean(item.quote, 240),
        }))
        .filter((item) => item.text.length > 0)
      gaps = (analysis.gaps ?? [])
        .slice(0, 8)
        .map((item) => ({
          gap: clean(item.gap, 400),
          closes: clean(item.closes, 400),
          sourceUrl: knownUrl(item.sourceUrl, allowedUrls),
          quote: clean(item.quote, 240),
        }))
        .filter((item) => item.gap.length > 0)
      actions = (analysis.actions ?? [])
        .slice(0, 8)
        .map((item, index) => ({ order: index + 1, text: clean(item.text, 300), sourceUrl: knownUrl(item.sourceUrl, allowedUrls) }))
        .filter((item) => item.text.length > 0)
    } else {
      modelNote = result.note
    }
  }

  // A policy page that exists but is not linked is a link a buyer cannot find,
  // not a missing policy: it stays a finding, but it cannot be critical.
  if (policy.unlinked && !policy.linked) {
    const POLICY_FINDING = /\b(terms|conditions|shipping|delivery|returns?|refunds?)\b/i
    gaps = gaps.map((gap) => ({
      ...gap,
      gap: POLICY_FINDING.test(gap.gap) ? gap.gap.replace(/priority\s*:\s*critical/gi, 'Priority: high') : gap.gap,
    }))
  }

  // Without the model, the mechanical checks still produce a readable report. Each
  // failed check becomes a finding in three parts: what we saw, what it costs a
  // buyer, and what closes it. The middle part is fixed copy per check, not a
  // guess about this business, and it says nothing the check cannot support.
  const failed = checks.filter((check) => check.state === 'fail')
  if (gaps.length === 0) {
    gaps = failed.map((check) => ({
      gap: `${asSentence(check.detail)} Impact: ${BUYER_COST[check.id] ?? BUYER_COST.default} Priority: ${CHECK_PRIORITY[check.id] ?? 'high'}.`,
      closes: asSentence(check.closes),
      sourceUrl: check.evidenceUrl,
      quote: '',
    }))
  }
  if (actions.length === 0) {
    actions = failed.map((check, index) => ({ order: index + 1, text: check.closes, sourceUrl: check.evidenceUrl }))
  }
  if (buyerView.length === 0) {
    buyerView = pages
      .filter((page) => page.kind !== 'sitemap' && page.status !== null && page.status < 400)
      .slice(0, 6)
      .map((page) => ({ text: pageWalk(page), sourceUrl: page.url, quote: '' }))
  }
  if (!business) {
    // Composed from the page itself, never invented: the title, the description
    // the site publishes for search, and its first heading.
    const described = (home.description ?? '').trim()
    const heading = (home.h1 ?? '').trim()
    const whatItIs = described
      ? `The site describes itself in one line: ${described.replace(/\s+/g, ' ').slice(0, 400)}`
      : heading
        ? `The home page opens with the heading "${heading.slice(0, 160)}" and does not describe the business in a sentence.`
        : 'The home page does not describe the business in a sentence.'
    business = {
      name: home.title || target.hostname,
      whatItIs,
      audience: 'The site does not say who it is for on the home page.',
    }
  }

  const modelUsed = Boolean(apiKey || groqKey) && !deterministic && modelNote === ''
  // Every model that was tried refused for the day, rather than failing on this
  // one request: the scan is held instead of being dressed up as finished.
  // Two models refusing for quota is the ceiling, not one flaky model: the scan
  // is then held for a retry after the reset instead of being called finished.
  const quotaHits = readingLog.filter((entry) => quotaOf(entry.note).limited).length
  const quotaGone = !modelUsed && !deterministic && quotaHits >= 2
  // Held, not finished: mode stays 'pending', which is what makes the app put this
  // scan in reading_queue, keyed by the scan row it saves.
  const fetchedAt = new Date().toISOString()
  // The class was read from the pages; it decides which checks ran and it is part
  // of the structured record, because a report about a restaurant and a report
  // about a B2B supplier are not comparable without it.
  const classReading = classifyBusiness(pages, allLinks)
  const structured = buildStructured({
    url: target.toString(),
    finalUrl: home.url,
    fetchedAt,
    businessClass: classReading.klass,
    business,
    buyerView,
    gaps,
    actions,
    checks,
    pages,
    competitors: competitors.map((entry) => ({
      url: entry.url,
      businessName: entry.businessName,
      reached: entry.reached,
    })),
    modelUsed,
    pageTexts,
    buyerCost: BUYER_COST,
    checkPriority: CHECK_PRIORITY,
  })

  return json({
    url: target.toString(),
    finalUrl: home.url,
    fetchedAt,
    structured: structured.report,
    structuredRejected: structured.rejected,
    business,
    buyerView,
    gaps,
    actions,
    checks,
    pages,
    competitors,
    competitorsReadAt: comparatorReadAt,
    model: {
      used: modelUsed,
      id: modelUsed ? readingModel || model : model,
      name: modelUsed ? readingModel || model : null,
      mode: modelUsed ? 'ready' : deterministic ? 'off' : 'pending',
      /** True when every model refused for the day: the scan is held, not finished. */
      queued: quotaGone,
      /** What the report says at the top of the written sections, in plain words. */
      readingLine: modelUsed
        ? ''
        : deterministic
          ? ''
          : quotaGone
            ? 'The written reading did not run for this scan: the free models are out of quota for today. This report is the mechanical checks only and the scan is held until the quota resets.'
            : 'The written reading did not run for this scan. This report is the mechanical checks only.',
      /** Where the ceiling is, model by model, so the next scan can be planned. */
      quota: readingLog.map((entry) => ({
        provider: entry.provider,
        model: entry.model,
        attempt: entry.attempt,
        ok: entry.ok,
        ...quotaOf(entry.note),
      })),
      attempts: readingAttempts,
      rescued: readingRescued,
      budgetMs: READING_BUDGET_MS,
      tried: readingLog,
      note: modelUsed
        ? 'Not captured in this version: real screenshots of the site, and competitor research with logos and verified links.'
        : apiKey
          ? `The model call failed (${modelNote}), so this report is the mechanical checks only.`
          : 'Written analysis needs a model key (OPENROUTER_API_KEY) on the project. This report is the mechanical checks only: what the pages say, what is missing, and what closes each gap.',
    },
  })
})

