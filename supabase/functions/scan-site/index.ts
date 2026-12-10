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

import { request as httpRequest, type RequestOptions } from 'node:http'
import { request as httpsRequest } from 'node:https'

interface ScanRequest {
  url?: string
  /** Optional free OpenRouter model id, so models can be compared without a redeploy. */
  model?: string
  context?: string
  links?: string[]
  documents?: { filename?: string; excerpt?: string }[]
  /** Up to three businesses to measure with exactly the same checks. */
  comparators?: string[]
  deterministic?: boolean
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
  /** Why this site counts as a peer, in one line, from what was read. */
  reason: string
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
  kind: 'home' | 'about' | 'shop' | 'contact' | 'terms' | 'sitemap' | 'extra'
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

function publicWebUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return false
  // Accept normal DNS names only. Raw addresses, single labels and reserved
  // suffixes are never scan input. WHATWG URL canonicalizes numeric IPv4 first.
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(host)) return false
  if (host.split('.').some(label => label.length > 63) || host.length > 253) return false
  return !/\.(?:local|internal|localhost|test|invalid|example|onion|arpa|home|lan|corp|nip\.io|sslip\.io)$/i.test('.' + host)
}

function publicAddress(address: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) {
    const [a, b, c, d] = address.split('.').map(Number)
    if ([a,b,c,d].some(octet => octet > 255)) return false
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)) return false
    if ((a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return false
    if ((a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 192 && b === 88 && c === 99)) return false
    if ((a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113)) return false
    return true
  }
  // Global IPv6 unicast only, excluding transition and special-use space.
  if (!/^[23][0-9a-f]{3}:[0-9a-f:.]+$/i.test(address)) return false
  return !/^(?:2002:|2001:(?:[0-9a-f]{0,2}|0[01][0-9a-f]{2}|db8):|3fff:)/i.test(address)
}

async function validatedPublicAddresses(url: URL, signal: AbortSignal): Promise<string[]> {
  if (!publicWebUrl(url) || signal.aborted) throw new Error('Only public website addresses can be read.')
  const host = url.hostname.replace(/\.$/, '')
  const lookup = async (family: 'A' | 'AAAA'): Promise<string[]> => {
    try { return await Deno.resolveDns(host, family) } catch (error) {
      if (error instanceof Error && error.name === 'NotFound') return []
      throw error
    }
  }
  let onAbort: (() => void) | undefined
  try {
    const addresses = await Promise.race([
      Promise.all([lookup('A'), lookup('AAAA')]).then(results => results.flat()),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new Error('The website lookup timed out.'))
        signal.addEventListener('abort', onAbort, { once: true })
      }),
    ])
    if (signal.aborted || !addresses.length || addresses.some(address => !publicAddress(address))) {
      throw new Error('The address did not resolve exclusively to public web addresses.')
    }
    return addresses
  } finally { if (onAbort) signal.removeEventListener('abort', onAbort) }
}

const PAGE_LIMIT = 400_000
const READ_REDIRECTS = new Set([301, 302, 303, 307, 308])
type NetworkPage = {status: number; text: string; redirect?: string}

/** The socket uses the exact vetted address, never a second DNS lookup.
 *  HTTP Host and TLS SNI/certificate checks still use the original hostname. */
function pinnedGet(url: URL, address: string, headers: Record<string, string>, signal: AbortSignal): Promise<NetworkPage> {
  return new Promise((resolve, reject) => {
    const request = url.protocol === 'https:' ? httpsRequest : httpRequest
    const options: RequestOptions = {
      hostname: address,
      headers: { ...headers, Host: url.host, 'Accept-Encoding': 'identity' },
      port: url.protocol === 'https:' ? 443 : 80,
      path: url.pathname + url.search,
      method: 'GET',
      signal,
      agent: false,
    }
    const req = request(url.protocol === 'https:' ? {...options, servername: url.hostname} : options, response => {
      const status = response.statusCode ?? 0
      if (READ_REDIRECTS.has(status)) {
        resolve({status, text: '', redirect: response.headers.location})
        response.destroy()
        return
      }
      const decoder = new TextDecoder()
      let text = '', bytes = 0
      response.on('data', (chunk: Uint8Array) => {
        const take = Math.min(PAGE_LIMIT - bytes, chunk.length)
        bytes += take
        text += decoder.decode(chunk.subarray(0, take), {stream: true})
        if (bytes >= PAGE_LIMIT) {
          resolve({status, text: text + decoder.decode()})
          response.destroy()
        }
      })
      response.once('end', () => resolve({status, text: text + decoder.decode()}))
      response.once('error', reject)
    })
    req.once('error', reject)
    req.end()
  })
}

async function fetchPublicPage(url: string, headers: Record<string, string>, signal: AbortSignal): Promise<{ status: number; text: string; finalUrl: string }> {
  let next = new URL(url)
  for (let hop = 0; hop <= 4; hop += 1) {
    const addresses = await validatedPublicAddresses(next, signal)
    let page: NetworkPage | undefined
    let lastError: unknown
    for (const address of addresses.slice(0, 3)) {
      if (signal.aborted) break
      try { page = await pinnedGet(next, address, headers, signal); break } catch (error) { lastError = error }
    }
    if (!page) throw lastError instanceof Error ? lastError : new Error('No public address answered.')
    if (!READ_REDIRECTS.has(page.status)) return {status: page.status, text: page.text, finalUrl: next.toString()}
    if (!page.redirect || hop === 4) throw new Error('The website redirected too many times or without a destination.')
    next = new URL(page.redirect, next)
  }
  throw new Error('Could not read the website.')
}

function normaliseUrl(input: string): URL | null {
  if (typeof input !== 'string' || !input.trim()) return null
  const raw = input.trim()
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    return publicWebUrl(url) ? url : null
  } catch { return null }
}

async function fetchPage(url: string): Promise<{ status: number | null; text: string; finalUrl: string; error?: string }> {
  const attempt = async (userAgent: string): Promise<{ status: number | null; text: string; finalUrl: string; error?: string }> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12_000)
    try {
      return await fetchPublicPage(url, {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,ar;q=0.8',
      }, controller.signal)
    } catch (error) {
      return { status: null as number | null, text: '', finalUrl: url, error: error instanceof Error ? error.message : 'fetch failed' }
    } finally {
      clearTimeout(timer)
    }
  }
  const first = await attempt(USER_AGENT)
  // A site that refuses a bot signature often answers a browser one. Retrying
  // with the same header would only repeat the refusal, so the second try
  // changes the signature, and the page that still fails keeps its reason.
  if (first.status === null || first.status >= 400 || !first.text) {
    const second = await attempt(BROWSER_UA)
    if (second.text && (second.status ?? 0) < 400) return second
    return { ...first, error: (first.error ?? 'HTTP ' + String(first.status)) + ' (retried as a browser)' }
  }
  return first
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
    if (match && match[1]) return textOf(decodeEntities(match[1])).trim()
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

function buildChecks(pages: PageResult[], sitemapFound: boolean, robotsFound: boolean, policy: PolicyFindings): Check[] {
  const home = pages.find((page) => page.kind === 'home')
  const contact = pages.find((page) => page.kind === 'contact')
  const terms = pages.find((page) => page.kind === 'terms')
  const shop = pages.find((page) => page.kind === 'shop')
  const homeUrl = home?.url ?? null
  const homeText = home ? `${home.title} ${home.description} ${home.h1}` : ''
  const staging = /staging|staging site|coming soon|lorem ipsum|under construction|placeholder/i.test(homeText)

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
    closes: 'Open with one sentence naming the product, the material and who it is for.',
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
    closes: 'One contact page with a form and an inbox that answers.',
  })

  const termsIsPolicy = terms ? /privacy|cookie|gdpr/i.test(terms.url) : false
  const policyRead = Boolean(terms && !termsIsPolicy)
  const unlinkedKind = policy.found.find((page) => page.url === policy.unlinked)?.kind ?? null

  checks.push({
    id: 'terms',
    label: 'Terms, shipping or returns',
    state: policyRead || policy.linked ? 'pass' : 'fail',
    detail: policyRead
      ? `Found at ${terms!.url}.`
      : policy.linked
        ? `A terms, shipping or returns page is linked from the site at ${policy.linked}.`
        : policy.unlinked
          ? `A ${policyLabel(unlinkedKind ?? 'terms')} page exists at ${policy.unlinked}, but no page read in this scan links to it. The policy is written; the route to it is missing.`
          : 'No terms, shipping or returns page exists: none is linked from the pages read, and the sitemap does not list one.',
    evidenceUrl: terms?.url ?? policy.linked ?? policy.unlinked ?? homeUrl,
    closes: policyRead || policy.linked
      ? 'Keep terms, lead times and shipping on the page a buyer reads before enquiring.'
      : policy.unlinked
        ? 'Link the existing policy page from the footer of every page, where a buyer looks for it.'
        : 'Publish terms, lead times and shipping, so a buyer can quote you internally.',
  })

  checks.push({
    id: 'catalogue',
    label: 'A catalogue with products',
    state: shop ? (shop.status && shop.status < 400 && shop.words > 60 ? 'pass' : 'fail') : 'fail',
    detail: shop
      ? `${shop.words} words on the catalogue page, ${plural(shop.prices.length, 'price')} visible.`
      : 'No shop, products or catalogue page found.',
    evidenceUrl: shop?.url ?? homeUrl,
    closes: 'One page per product family with size, finish, MOQ and lead time.',
  })

  checks.push({
    id: 'prices',
    label: 'Whether prices are visible',
    state: home ? (home.prices.length > 0 ? 'pass' : 'unknown') : 'unknown',
    detail: home && home.prices.length > 0 ? `Prices on the home page: ${home.prices.slice(0, 5).join(', ')}.` : 'No prices visible on the home page.',
    evidenceUrl: homeUrl,
    closes: 'Show a trade price or an FOB ladder, not only retail prices.',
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
    closes: 'Describe each product image in its alt text.',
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
    closes: 'Publish a robots.txt that does not block the shop or the trade pages.',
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
  default: 'The check failed, so the thing it tests is not there for a buyer to use.',
}

/** How much a failed check usually costs. The scanner knows the mechanism; it
 *  does not know this business, so nothing here is ever critical. */
const CHECK_PRIORITY: Record<string, string> = {
  reachable: 'critical',
  catalogue: 'high',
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
const READING_BUDGET_MS = 20_000

/** One model call may not take longer than this, so a silent model cannot eat the budget. */
const MODEL_CALL_MS = 12_000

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
    (item) => item && 'gap' in item && typeof item.gap === 'string' && !opensWithObservation(item.gap),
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
    const left = READING_BUDGET_MS - (Date.now() - started)
    if (left < 4_000) {
      log.push({ provider: entry.provider, model: entry.model, attempt: 1, ok: false, repaired: false, note: 'the reading ran out of time' })
      break
    }
    const key = entry.provider === 'groq' ? keys.groq : keys.openrouter
    const result = await callModel(entry.model, key, payload, Math.min(left, MODEL_CALL_MS), entry.provider)
    const ok = usableAnalysis(result.analysis)
    if (ok && result.repaired) rescued += 1
    log.push({
      provider: entry.provider,
      model: entry.model,
      attempt: 1,
      ok,
      repaired: result.repaired,
      note: ok ? '' : result.note || 'the answer was not usable JSON',
    })
    if (ok) return { analysis: result.analysis, model: entry.model, attempts: log.length, rescued, log }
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
  // The first hop also passed the scanner check before becoming a PageResult.
  // Image providers operate on their own networks, outside this fetch client.
  try { await validatedPublicAddresses(new URL(pageUrl), AbortSignal.timeout(3500)) } catch { return null }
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

async function measureComparator(raw: string, readAt: string, marketBrand?: string): Promise<ComparatorReading | null> {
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
      reason: '',
      prices: [],
      checks: [],
    }
  }
  const home = analysePage(homeFetch.text, homeFetch.finalUrl, 'home', homeFetch.status)
  if (marketBrand) {
    const finalHost = new URL(homeFetch.finalUrl).hostname.replace(/^www\./, '')
    const originalHost = target.hostname.replace(/^www\./, '')
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
    const brand = normalize(marketBrand)
    const publisher = normalize([home.title, home.description, home.h1].join(' '))
    if (homeFetch.status !== 200 || finalHost !== originalHost || brand.length < 4 || !publisher.includes(brand)) return null
    if (/domain for sale|buy this domain|domain parking|registered at/i.test(home.title + ' ' + home.description)) return null
  }
  const links = linksIn(homeFetch.text, homeFetch.finalUrl)
  const wanted: { kind: PageResult['kind']; url: string | null }[] = [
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
  const checks = buildChecks(pages, sitemapAnswered, (robots.status ?? 0) > 0 && (robots.status ?? 500) < 400, policy)
  const prices = pages.flatMap((page) => page.prices)
  return {
    url: target.toString(),
    finalUrl: homeFetch.finalUrl,
    businessName: home.title || target.hostname,
    readAt,
    reached: true,
    currency: currencyOf(prices),
    prices: prices.slice(0, 6),
    reason: '',
    checks: checks.map((check) => ({
      id: check.id,
      label: check.label,
      state: check.state,
      detail: check.detail,
      evidenceUrl: check.evidenceUrl ?? null,
    })),
  }
}

/** A plain browser signature, used only when a site refuses the bot one. */
const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

/** Domains that are never a peer business: marketplaces, directories, social, news. */
const NOT_A_PEER = ['amazon.', 'etsy.', 'jumia.', 'noon.', 'olx.', 'facebook.', 'instagram.', 'pinterest.', 'tiktok.', 'youtube.', 'wikipedia.', 'linkedin.', 'reddit.', 'quora.', 'medium.', 'twitter.', 'x.com', 'yelp.', 'tripadvisor.', 'yellowpages.', 'trustpilot.', 'indeed.', 'glassdoor.', 'alibaba.', 'aliexpress.', 'ebay.', 'booking.com', 'airbnb.', 'google.', 'bing.com', 'duckduckgo.', 'microsoft.', 'apple.com', 'play.google', 'apps.apple', 'shopify.com', 'wix.com', 'squarespace.com', 'godaddy.com', 'wordpress.com', 'blogspot.', 'weebly.', 'behance.', 'dribbble.', 'bbc.', 'cnn.', 'reuters.', 'forbes.', 'bloomberg.', 'github.', 'wikimedia.', 'archive.org', 'crunchbase.', 'similarweb.', 'statista.']

/** The query is built from the site's own words plus the market it sells in.
 *  The brand name is dropped: searching for it only returns the client again. */
function searchQuery(words: string[], market: string, host: string): string {
  const brand = host.replace(/^www\./, '').split('.')[0].toLowerCase()
  const keep = words.filter((word) => word !== brand && !brand.includes(word) && !word.includes(brand))
  const place = market.startsWith('the country') ? '' : market
  return (keep.slice(0, 6).join(' ') + ' ' + place).replace(/\s+/g, ' ').trim()
}

/** Result hosts out of a results page, one per business, never a marketplace. */
function hostsFrom(html: string, engine: string): string[] {
  const out: string[] = []
  const push = (value: string) => {
    try {
      const url = new URL(value.startsWith('http') ? value : 'https://' + value)
      const host = url.hostname.replace(/^www\./, '').toLowerCase()
      if (!host.includes('.')) return
      if (NOT_A_PEER.some((blocked) => host.includes(blocked))) return
      if (!out.includes(host)) out.push(host)
    } catch {
      return
    }
  }
  if (engine === 'bing') {
    for (const block of html.split('class="b_algo"').slice(1)) {
      const label = block.match(/aria-label="([a-z0-9.-]+\.[a-z]{2,})"/i)
      if (label) { push(label[1]); continue }
      const cite = block.match(/<cite[^>]*>([\s\S]*?)<\/cite>/i)
      if (cite) push(cite[1].replace(/<[^>]+>/g, '').split(/[ \u203a\/]/)[0].trim())
    }
  } else if (engine === 'duckduckgo') {
    for (const match of html.matchAll(/uddg=([^&"]+)/g)) push(decodeURIComponent(match[1]))
  } else if (engine === 'mojeek') {
    for (const match of html.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*class="ob"/g)) push(match[1])
    for (const match of html.matchAll(/<a class="ob"[^>]*href="(https?:\/\/[^"]+)"/g)) push(match[1])
  }
  return out
}

/** A real search with no key and no paid tier. Each engine is tried in turn;
 *  one that answers with a challenge page is skipped rather than trusted, and
 *  the reason each engine gave is kept so the page can say what was tried. */
async function searchWeb(query: string): Promise<{ hosts: string[]; engine: string; note: string }> {
  const engines: { name: string; url: string }[] = [
    { name: 'duckduckgo', url: 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query) },
    { name: 'bing', url: 'https://www.bing.com/search?count=30&q=' + encodeURIComponent(query) },
    { name: 'mojeek', url: 'https://www.mojeek.com/search?q=' + encodeURIComponent(query) },
  ]
  const notes: string[] = []
  for (const engine of engines) {
    const page = await fetchPage(engine.url)
    if (!page.text) { notes.push(engine.name + ' did not answer'); continue }
    const hosts = hostsFrom(page.text, engine.name)
    if (hosts.length === 0) { notes.push(engine.name + ' returned no usable result'); continue }
    return { hosts: hosts.slice(0, 12), engine: engine.name, note: notes.join('; ') }
  }
  return { hosts: [], engine: 'none', note: notes.join('; ') || 'no search engine answered' }
}

/** The model writes the search queries from the site's own words; it never
 *  names a business itself. A deterministic query is always kept as a fallback,
 *  so a model that is rate limited cannot leave the step empty. */
async function searchQueries(
  category: string,
  words: string[],
  market: string,
  host: string,
  key: string,
): Promise<string[]> {
  const brand = host.replace(/^www\./, '').split('.')[0].toLowerCase()
  const place = market.startsWith('the country') ? '' : market
  const plain = words.filter((word) => word !== brand && !brand.includes(word)).slice(0, 4).join(' ')
  const fallback: string[] = []
  if (plain) fallback.push((plain + ' ' + place).replace(/\s+/g, ' ').trim().toLowerCase())
  if (!key) return fallback
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: GROQ_MODELS[0],
        temperature: 0.2,
        max_tokens: 140,
        messages: [
          { role: 'system', content: 'You write short web search queries. You never answer the question yourself, never name a business, and never use the site: operator or quotes.' },
          { role: 'user', content: 'Write three short web search queries that would find small independent businesses selling the same thing as this one, in its own market. Business: ' + category.slice(0, 200) + '. Market: ' + (place || 'unknown') + '. One query per line, nothing else.' },
        ],
      }),
      signal: AbortSignal.timeout(9000),
    })
    if (!response.ok) return fallback
    const data = await response.json()
    const text = String(data?.choices?.[0]?.message?.content ?? '')
    const lines = text
      .split(String.fromCharCode(10))
      .map((line) => line.replace(/^[\s\-*\d.]+/, '').trim().toLowerCase())
      .filter((line) => line.length > 3 && line.length < 80 && !line.includes('site:'))
      .map((line) => (place && !line.includes(place.toLowerCase()) ? line + ' ' + place.toLowerCase() : line))
    const unique: string[] = []
    for (const line of [...lines, ...fallback]) if (!unique.includes(line)) unique.push(line)
    return unique.slice(0, 3)
  } catch {
    return fallback
  }
}

/** Amazon Egypt is a lead source, not proof that a brand sells directly in Egypt. */
type MarketplaceLead = { brand: string; listing: string; url: string }
const AMAZON_EG = 'https://www.amazon.eg'
function marketplaceProductIds(html: string): string[] {
  const results = html.match(/<div\b[^>]*data-component-type=["']s-search-result["'][^>]*>/gi) ?? []
  return [...new Set(results.flatMap(tag => {
    const id = tag.match(/\bdata-asin=["']([A-Z0-9]{10})["']/i)?.[1]
    const isAd = /(?:sponsored|AdHolder)/i.test(tag)
    return id && !isAd ? [id.toUpperCase()] : []
  }))].slice(0, 6)
}

function marketplaceBrand(html: string): { brand: string; slug: string } | null {
  const byline = html.match(/<a\b[^>]*\bid=["']bylineInfo["'][^>]*>([\s\S]{0,350}?)<\/a>/i)
  if (!byline) return null
  const label = textOf(decodeEntities(byline[1]))
  const fromLabel = label.match(/^(?:Brand:\s*(.+)|Visit the (.+) Store)$/i)
  if (!fromLabel) return null
  const brand = (fromLabel[1] || fromLabel[2]).trim().slice(0, 70)
  const store = byline[0].match(/\bhref=["'](?:https:\/\/www\.amazon\.eg)?(?:\/-\/en)?\/stores\/([A-Za-z0-9-]{3,60})\//i)?.[1]
  const slug = (store ?? brand).toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!/^[a-z][a-z0-9]{3,39}$/.test(slug) || /^(?:generic|unbranded|unknown|amazon|none|master)$/.test(slug)) return null
  return { brand: store ? store.replace(/-/g, ' ') : brand, slug }
}

async function marketPage(path: string): Promise<{ status: number; text: string }> {
  try {
    const response = await fetch(AMAZON_EG + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(4200),
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html', 'Accept-Language': 'en' },
    })
    if (!response.ok || !response.body) return { status: response.status, text: '' }
    const reader = response.body.getReader(); const decoder = new TextDecoder(); let text = ''
    try {
      while (text.length < 750_000) {
        const part = await reader.read()
        if (part.done) break
        text += decoder.decode(part.value, { stream: true })
      }
    } finally { void reader.cancel().catch(() => {}) }
    return { status: response.status, text: text.slice(0, 750_000) }
  } catch { return { status: 0, text: '' } }
}

async function marketplaceCandidates(words: string[], market: string): Promise<{ leads: MarketplaceLead[]; note: string }> {
  const query = words.slice(0, 3).join(' ').trim()
  if (market !== 'Egypt' || query.length < 4) return { leads: [], note: '' }
  const page = await marketPage('/-/en/s?k=' + encodeURIComponent(query))
  const ids = marketplaceProductIds(page.text)
  if (ids.length === 0) return { leads: [], note: 'Amazon Egypt: ' + (page.status === 200 ? 'no readable product results' : page.status ? 'HTTP ' + page.status : 'no response') + ' for "' + query + '".' }
  const products = await Promise.all(ids.map(async id => {
    const path = '/-/en/dp/' + id
    const product = await marketPage(path)
    const brand = marketplaceBrand(product.text)
    return brand ? { ...brand, listing: AMAZON_EG + path } : null
  }))
  const leads: MarketplaceLead[] = []
  const seen = new Set<string>()
  for (const product of products) {
    if (!product || seen.has(product.slug)) continue
    seen.add(product.slug)
    for (const suffix of ['.com', '.eg', '.co']) {
      leads.push({ brand: product.brand, listing: product.listing, url: 'https://' + product.slug + suffix })
    }
  }
  return { leads: leads.slice(0, 8), note: 'Amazon Egypt: looked at ' + ids.length + ' product listings for "' + query + '". ' + seen.size + ' named brands supplied possible websites to check.' }
}

const SUPABASE_REST = (Deno.env.get('SUPABASE_URL') ?? '') + '/rest/v1'
const SERVICE_KEY = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').replace(/\s+/g, '')

/** Peers already verified for this category and market. Nothing enters the
 *  index unread, and a vetoed row is never returned, so a rejection sticks. */
async function indexPeers(categoryKey: string, country: string): Promise<{ domain: string; reason: string; evidence: string; source: string; evidenceUrls: string[] }[]> {
  if (!SUPABASE_REST || !SERVICE_KEY) return []
  try {
    const url = SUPABASE_REST + '/competitor_index?select=domain,reason,evidence_urls,source&status=eq.verified&category_key=eq.' + encodeURIComponent(categoryKey) + '&country=eq.' + encodeURIComponent(country) + '&limit=5'
    const response = await fetch(url, { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY } })
    if (!response.ok) return []
    const rows = await response.json()
    if (!Array.isArray(rows)) return []
    return rows.filter((row) => row && row.domain).map((row) => ({ domain: String(row.domain), reason: String(row.reason ?? ''), source: String(row.source ?? ''), evidenceUrls: Array.isArray(row.evidence_urls) ? row.evidence_urls.map(String) : [], evidence: Array.isArray(row.evidence_urls) && row.evidence_urls.length > 0 ? String(row.evidence_urls[0]) : '' }))
  } catch {
    return []
  }
}

/** What the scan verified is remembered, so the next scan for this category
 *  starts from a known set instead of an empty page. */
async function indexSave(
  categoryKey: string,
  country: string,
  domain: string,
  reason: string,
  evidenceUrls: string[],
  source: string,
): Promise<void> {
  if (!SUPABASE_REST || !SERVICE_KEY) return
  try {
    await fetch(SUPABASE_REST + '/competitor_index?on_conflict=category_key,country,domain', {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: 'Bearer ' + SERVICE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        category_key: categoryKey,
        country,
        domain,
        status: 'verified',
        reason,
        evidence_urls: evidenceUrls,
        source,
        last_read_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
    })
  } catch {
    // A failed write costs the next scan a lookup, never the report in hand.
  }
}

async function indexVetoed(categoryKey: string, country: string, domain: string): Promise<boolean> {
  if (!SERVICE_KEY) return false
  try {
    const query = new URLSearchParams({ select: 'id', limit: '1', category_key: 'eq.' + categoryKey, country: 'eq.' + country, domain: 'eq.' + domain, status: 'eq.vetoed' })
    const response = await fetch(SUPABASE_REST + '/competitor_index?' + query, {signal: AbortSignal.timeout(2500), headers: {apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY}})
    return response.ok && (await response.json()).length > 0
  } catch { return false }
}

async function indexRecordRun(categoryKey: string, country: string, origin: string, sources: string[], candidatesFound: number, verifiedFound: number): Promise<void> {
  if (!SERVICE_KEY || !categoryKey) return
  try {
    await fetch(SUPABASE_REST + '/competitor_index_runs', {
      method: 'POST', signal: AbortSignal.timeout(2500),
      headers: {apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal'},
      body: JSON.stringify({category_key: categoryKey, country, scanned_url: origin, sources, candidates_found: candidatesFound, verified_found: verifiedFound}),
    })
  } catch { /* Discovery still renders when logging is unavailable. */ }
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
  const wanted: { kind: PageResult['kind']; url: string | null }[] = [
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
  const excerpts: { url: string; text: string }[] = [{ url: home.url, text: textOf(homeFetch.text).slice(0, 2000) }]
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
        opening: '',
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
    excerpts.push({ url: fetched.finalUrl, text: textOf(fetched.text).slice(0, 2000) })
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
  const checks = buildChecks(pages, sitemapAnswered, (robots.status ?? 0) > 0 && (robots.status ?? 500) < 400, policy)

  // The comparator set is measured with the same checks, at the same time, so a
  // row in the table means the same thing on both sides of it.
  const comparatorReadAt = new Date().toISOString()
  const competitors: ComparatorReading[] = []

  // Where the business sells, from what its own pages say: the currency on its
  // prices, then its domain. Never assumed from the language it writes in.
  const clientPrices = pages.flatMap((page) => page.prices)
  const clientCurrency = currencyOf(clientPrices)
  const countryOf: Record<string, string> = {
    EGP: 'Egypt',
    SAR: 'Saudi Arabia',
    AED: 'United Arab Emirates',
    KWD: 'Kuwait',
    QAR: 'Qatar',
    JOD: 'Jordan',
    MAD: 'Morocco',
    USD: 'the United States',
    EUR: 'the euro area',
    GBP: 'the United Kingdom',
  }
  const tldMarket: Record<string, string> = { eg: 'Egypt', sa: 'Saudi Arabia', ae: 'United Arab Emirates', kw: 'Kuwait', qa: 'Qatar', jo: 'Jordan', ma: 'Morocco', uk: 'the United Kingdom', de: 'Germany', fr: 'France', us: 'the United States' }
  const tld = (target.hostname.split('.').pop() ?? '').toLowerCase()
  const marketFromDomain = tldMarket[tld] ?? ''
  const market = (clientCurrency && countryOf[clientCurrency]) || marketFromDomain || 'the country the site sells in'
  const marketKnown = market !== 'the country the site sells in'
  // The category comes from the site's own description of itself.
  const category = [home.title, home.description, home.h1].filter(Boolean).join('. ').replace(/\s+/g, ' ').trim().slice(0, 220)
  const categoryWords = [...new Set(
    category
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 3 && !['that', 'this', 'with', 'from', 'their', 'they', 'have', 'which', 'your', 'about', 'into'].includes(word)),
  )].slice(0, 8)

  const searched: string[] = []
  const dropped: { url: string; why: string }[] = []
  const asked: string[] = (body.comparators ?? []).map((entry) => String(entry))
  const discoveryKey = (Deno.env.get('GROQ_API_KEY') ?? '').replace(/\s+/g, '')
  // The index is the point: a category worked out once is not worked out again.
  // The key names the category, never the business: a brand word in the key
  // would give every site its own bucket and the index would never be reused.
  const brandWord = target.hostname.replace(/^www\./, '').split('.')[0].toLowerCase()
  const keyWords = categoryWords.filter((word) => word !== brandWord && !brandWord.includes(word) && !word.includes(brandWord))
  let storedPeerCount = 0
  const indexedByHost = new Map<string, { source: string; evidenceUrls: string[] }>()
  const categoryKey = (keyWords.length >= 2 ? keyWords.slice(0, 2) : categoryWords.slice(0, 2)).join('-')
  if (asked.length === 0) {
    const stored = await indexPeers(categoryKey, market)
    storedPeerCount = stored.length
    for (const peer of stored) indexedByHost.set(peer.domain, peer)
    if (stored.length > 0) {
      searched.push('Read from the competitor index: ' + stored.length + ' businesses already verified for this category in ' + market + '.')
      for (const peer of stored) {
        const url = peer.evidence && peer.evidence.startsWith('http') ? peer.evidence : 'https://' + peer.domain
        if (!asked.includes(url)) asked.push(url)
      }
    }
  }
  if (asked.length === 0) {
    // A model naming peers from memory is not a source: it either invents them
    // or answers nothing. Writing a query is not recall of a fact, though, so the
    // model writes the queries and a real results page answers them. Every host
    // that comes back is opened and checked before it can appear as a peer.
    const queries = await searchQueries(category, categoryWords, market, target.hostname, discoveryKey)
    for (const query of queries.slice(0, 3)) {
      const found = await searchWeb(query)
      searched.push('Searched "' + query + '" on ' + found.engine + (found.note ? ' (' + found.note + ')' : ''))
      if (found.hosts.length === 0) continue
      for (const host of found.hosts) {
        const url = 'https://' + host
        if (!asked.includes(url)) asked.push(url)
      }
      break
    }
    if (asked.length === 0) {
      searched.push('No search engine returned a usable list of businesses for those queries.')
    }
  }
  // Only query the marketplace when there is no explicit list and the index is short.
  const marketLeads = new Map<string, MarketplaceLead>()
  if (!(body.comparators?.length) && storedPeerCount < 3 && marketKnown) {
    const marketplace = await marketplaceCandidates(keyWords, market)
    if (marketplace.note) searched.push(marketplace.note)
    for (const lead of marketplace.leads) if (!marketLeads.has(lead.url)) marketLeads.set(lead.url, lead)
    // Keep indexed peers first. Reserve a bounded group of cold-scan slots for leads.
    asked.splice(storedPeerCount, 0, ...marketLeads.keys())
  }
  const blockedHosts = NOT_A_PEER
  const measuredHosts = new Set<string>()
  const verifiedMarketBrands = new Set<string>()
  for (const raw of asked) {
    if (competitors.length >= 3) break
    const candidateUrl = raw
    if (blockedHosts.some((host) => candidateUrl.toLowerCase().includes(host))) {
      dropped.push({ url: candidateUrl, why: 'A marketplace, not a business selling the same thing itself.' })
      continue
    }
    if (target.hostname && candidateUrl.toLowerCase().includes(target.hostname.toLowerCase())) continue
    const lead = marketLeads.get(candidateUrl)
    const host = normaliseUrl(candidateUrl)?.hostname.replace(/^www\./, '') ?? ''
    if (host && measuredHosts.has(host)) continue
    if (lead && verifiedMarketBrands.has(lead.brand.toLowerCase())) continue
    if (host && await indexVetoed(categoryKey, market, host)) {
      dropped.push({ url: candidateUrl, why: 'Previously ruled out as a peer.' })
      continue
    }
    const measured = await measureComparator(candidateUrl, comparatorReadAt, lead?.brand)
    if (!measured) {
      dropped.push({ url: candidateUrl, why: lead ? 'The possible site did not independently identify itself as this marketplace brand.' : 'That is not a website address.' })
      continue
    }
    if (!measured.reached) {
      dropped.push({ url: measured.url, why: 'The site did not answer (' + (measured.error ?? 'no response') + '), so nothing could be read.' })
      continue
    }
    const readText = measured.checks.map((check) => check.detail).join(' ').toLowerCase()
    const sharesCategory = (lead ? keyWords : categoryWords).filter((word) => readText.includes(word)).length >= 2
    const sharesMarket = !marketKnown ||
      (clientCurrency !== null && measured.currency === clientCurrency) ||
      readText.includes(market.toLowerCase())
    if (!sharesCategory) {
      dropped.push({ url: measured.url, why: 'It answered, but its own pages do not read like ' + category.slice(0, 60) + '.' })
      continue
    }
    if (!sharesMarket) {
      dropped.push({ url: measured.url, why: 'It sells something similar, but nothing on its pages puts it in ' + market + '.' })
      continue
    }
    measured.reason =
      'Reads as a peer: it sells the same kind of thing in ' + market +
      (measured.currency ? ', with prices in ' + measured.currency : '') +
      '. The same checks were run on ' +
      new Date(measured.readAt).toISOString().slice(0, 10) + '.'
    competitors.push(measured)
    if (host) measuredHosts.add(host)
    if (lead) verifiedMarketBrands.add(lead.brand.toLowerCase())
    const evidence = [...new Set(measured.checks.map(check => check.evidenceUrl).filter((url): url is string => Boolean(url)))].slice(0, 5)
    if (lead) evidence.push(lead.listing)
    const prior = indexedByHost.get(host)
    if (prior?.source === 'amazon-eg' && !lead) {
      for (const url of prior.evidenceUrls) if (url.startsWith(AMAZON_EG + '/') && !evidence.includes(url)) evidence.push(url)
    }
    await indexSave(categoryKey, market, host, measured.reason, evidence, lead || prior?.source === 'amazon-eg' ? 'amazon-eg' : 'scan')
  }

  await indexRecordRun(categoryKey, market, target.origin, searched, new Set(asked).size, competitors.length)
  const discovery = { market, category, searched, dropped, asked: asked.slice(0, 8) };

  // The key must be one clean token: a stray space or line break inside it
  // makes the Authorization header invalid and OpenRouter answers 401.
  const apiKey = (Deno.env.get('OPENROUTER_API_KEY') ?? '').replace(/\s+/g, '')
  const groqKey = (Deno.env.get('GROQ_API_KEY') ?? '').replace(/\s+/g, '')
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

  return json({
    url: target.toString(),
    finalUrl: home.url,
    fetchedAt: new Date().toISOString(),
    business,
    buyerView,
    gaps,
    actions,
    checks,
    pages,
    competitors,
    competitorsReadAt: comparatorReadAt,
    discovery,
    model: {
      used: modelUsed,
      id: modelUsed ? readingModel || model : model,
      name: modelUsed ? readingModel || model : null,
      mode: modelUsed ? 'ready' : deterministic ? 'off' : 'pending',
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

