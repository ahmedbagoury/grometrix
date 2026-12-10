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

interface ScanRequest {
  url?: string
  /** Optional free OpenRouter model id, so models can be compared without a redeploy. */
  model?: string
  context?: string
  links?: string[]
  documents?: { filename?: string; excerpt?: string }[]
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

function analysePage(html: string, url: string, kind: PageResult['kind'], status: number | null): PageResult {
  const text = textOf(html)
  const images = (html.match(/<img\b/gi) ?? []).length
  const imagesWithAlt = (html.match(/<img\b[^>]*\balt=["'][^"']+["']/gi) ?? []).length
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
    imagesWithoutAlt: Math.max(0, images - imagesWithAlt),
    prices: pricesIn(text),
    hasForm: /<form\b/i.test(html),
    screenshotUrl: null,
  }
}

function buildChecks(pages: PageResult[], sitemapFound: boolean, robotsFound: boolean): Check[] {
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
    detail: home?.h1 ? `"${home.h1.slice(0, 160)}"` : 'No H1: the page opens without saying what this is.',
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

  checks.push({
    id: 'terms',
    label: 'Terms, shipping or returns',
    state: terms && !termsIsPolicy ? 'pass' : 'fail',
    detail: terms
      ? termsIsPolicy
        ? `Only a privacy policy was found (${terms.url}); no terms, shipping or returns page.`
        : `Found at ${terms.url}.`
      : 'No terms, shipping or returns page found.',
    evidenceUrl: terms?.url ?? homeUrl,
    closes: 'Publish terms, lead times and shipping, so a buyer can quote you internally.',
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
      ? `${home.imagesWithoutAlt} of ${home.images} images have no alt text.`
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

async function callModel(
  model: string,
  apiKey: string,
  payload: { url: string; pages: PageResult[]; excerpts: { url: string; text: string }[]; checks: Check[]; context: string; documents: { filename?: string; excerpt?: string }[] },
): Promise<{ analysis: ModelAnalysis | null; note: string }> {
  const system = SYSTEM_PROMPT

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
  const timer = setTimeout(() => controller.abort(), 60_000)
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://ahmedbagoury.github.io/grometrix/',
        'X-Title': 'GROMETRIX site scan',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 2400,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    if (!response.ok) {
      const detail = await response.text()
      return { analysis: null, note: `The model answered ${response.status}: ${detail.slice(0, 200)}` }
    }
    const body = await response.json()
    const text: string = body?.choices?.[0]?.message?.content ?? ''
    const parsed = parseAnalysis(text)
    if (!parsed) return { analysis: null, note: 'The model answered with something that was not JSON.' }
    return { analysis: parsed, note: '' }
  } catch (error) {
    return { analysis: null, note: error instanceof Error ? error.message : 'The model call failed.' }
  } finally {
    clearTimeout(timer)
  }
}

/** Models sometimes wrap JSON in a fence or add a sentence around it. */
function parseAnalysis(text: string): ModelAnalysis | null {
  const trimmed = (text || '').trim()
  if (!trimmed) return null
  const candidates = [trimmed]
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) candidates.push(fenced[1].trim())
  const first = trimmed.indexOf('{')
  const last = trimmed.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1))
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as ModelAnalysis
      if (parsed && typeof parsed === 'object') return parsed
    } catch {
      // Try the next shape.
    }
  }
  return null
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
    { kind: 'terms', url: findLink(links, ['terms', 'shipping', 'returns', 'delivery', 'privacy']) },
  ]

  const extraLinks = (body.links ?? [])
    .map((link) => normaliseUrl(link))
    .filter((link): link is URL => link !== null)
    .slice(0, 3)
    .map((link) => ({ kind: 'extra' as const, url: link.toString() }))

  const pages: PageResult[] = [home]
  const excerpts: { url: string; text: string }[] = [{ url: home.url, text: textOf(homeFetch.text).slice(0, 2000) }]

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
        prices: [],
        hasForm: false,
        screenshotUrl: null,
        error: fetched.error ?? 'no response',
      })
      continue
    }
    pages.push(analysePage(fetched.text, fetched.finalUrl, candidate.kind, fetched.status))
    excerpts.push({ url: fetched.finalUrl, text: textOf(fetched.text).slice(0, 2000) })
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
  const checks = buildChecks(pages, (sitemap.status ?? 0) > 0 && (sitemap.status ?? 500) < 400, (robots.status ?? 0) > 0 && (robots.status ?? 500) < 400)

  // The key must be one clean token: a stray space or line break inside it
  // makes the Authorization header invalid and OpenRouter answers 401.
  const apiKey = (Deno.env.get('OPENROUTER_API_KEY') ?? '').replace(/\s+/g, '')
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

  if (apiKey) {
    const result = await callModel(model, apiKey, {
      url: target.toString(),
      pages,
      excerpts,
      checks,
      context: body.context ?? '',
      documents: body.documents ?? [],
    })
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

  // Without the model, the mechanical checks still produce a readable report: every
  // failed check becomes a gap with the action that closes it.
  const failed = checks.filter((check) => check.state === 'fail')
  if (gaps.length === 0) {
    gaps = failed.map((check) => ({
      gap: `${check.label}: ${check.detail}`,
      closes: check.closes,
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
    business = {
      name: home.title || target.hostname,
      whatItIs: home.description || 'Not known from the site: the home page does not describe the business in a sentence.',
      audience: 'Not known from the site.',
    }
  }

  const modelUsed = Boolean(apiKey) && modelNote === ''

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
    model: {
      used: modelUsed,
      id: model,
      name: modelUsed ? model : null,
      note: modelUsed
        ? 'Not captured in this version: real screenshots of the site, and competitor research with logos and verified links.'
        : apiKey
          ? `The model call failed (${modelNote}), so this report is the mechanical checks only.`
          : 'Written analysis needs a model key (OPENROUTER_API_KEY) on the project. This report is the mechanical checks only: what the pages say, what is missing, and what closes each gap.',
    },
  })
})

