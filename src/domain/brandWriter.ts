/**
 * What the pages add up to, before anyone writes a sentence.
 *
 * Two kinds of statement live here and they are kept apart on purpose:
 * an observation is counted from the material (prices, scripts, headings, links),
 * an interpretation is a reading that the writer must label as a reading. Nothing
 * in this file claims to know what the brand intends.
 */

import type { BrandMaterial, PublishedLine } from './brandMaterial'

export interface Observation {
  /** What was looked at. */
  looked: string
  /** Where it was looked at. */
  where: string
  /** What was found, in the material's own numbers. */
  found: string
  /** The lines that carry it. */
  lines: PublishedLine[]
}

export interface Reading {
  /** The claim, always phrased as a reading of the material. */
  reading: string
  /** The observation it rests on, by index. */
  restsOn: number[]
}

export interface BrandInterpretation {
  observations: Observation[]
  readings: Reading[]
  /** Absences that were measured, with what was looked for and where. */
  absences: Observation[]
  /** What the pass could not see, stated rather than filled. */
  limits: string[]
}

const JARGON = /\b(funnel|conversion rate|CTR|UX|UI|KPI|SEO|CTA|bounce|engagement rate|sessions?)\b/i

/** Cost sentences that would fit any brand on earth, so they say nothing. */
const GENERIC_COST =
  /\b(los(e|es|ing) (trust|loyalty|revenue|sales|growth|potential)|choose(s)? (a )?competitor|reduce(s)? revenue|miss(es)? (growth|opportunit)|hurt(s)? (the )?brand)\b/i

/** The span of a price list, from its own numbers. */
function priceSpan(prices: string[]): { low: number | null; high: number | null; count: number } {
  const values = prices
    .map((price) => Number(price.replace(/[^\d.]/g, '')))
    .filter((value) => Number.isFinite(value) && value > 0)
  if (values.length === 0) return { low: null, high: null, count: 0 }
  return { low: Math.min(...values), high: Math.max(...values), count: prices.length }
}

export function interpret(material: BrandMaterial): BrandInterpretation {
  const observations: Observation[] = []
  const absences: Observation[] = []
  const limits: string[] = []

  const menu = material.pages.find((page) => page.page === 'menu')
  const home = material.pages.find((page) => page.page === 'home')
  const about = material.pages.find((page) => page.page === 'about')
  const arabic = material.pages.reduce((total, page) => total + page.script.arabic, 0)
  const latin = material.pages.reduce((total, page) => total + page.script.latin, 0)
  const words = material.pages.reduce((total, page) => total + page.words, 0)

  // 1. The language the site actually speaks.
  observations.push({
    looked: 'the language every published line is written in',
    where: material.pages.map((page) => page.page).join(', '),
    found: `${arabic} Arabic characters and ${latin} Latin letters across ${words} words on ${material.pages.length} pages`,
    lines: material.pages.flatMap((page) => page.lines).slice(0, 0),
  })

  // 2. The offer as the menu states it.
  if (menu) {
    const span = priceSpan(menu.prices)
    observations.push({
      looked: 'how the menu is built and what it costs',
      where: menu.url,
      found: `${menu.headings.length} headings, ${menu.prices.length} prices${span.low !== null ? ` from ${span.low} to ${span.high}` : ''}`,
      lines: menu.lines.slice(0, 6),
    })
  }

  // 3. What the brand says about itself, in its own words.
  if (about || home) {
    observations.push({
      looked: 'the lines where the brand describes itself',
      where: [about?.url, home?.url].filter(Boolean).join(', '),
      found: `${material.claims.length} such lines`,
      lines: material.claims,
    })
  }

  // 4. Where a new customer is asked to go.
  observations.push({
    looked: 'the route a new customer is offered',
    where: material.pages.map((page) => page.page).join(', '),
    found: material.paths.length
      ? material.paths.map((path) => `${path.label} -> ${path.href}`).join('; ')
      : 'no ordering, menu or booking link on any page read',
    lines: [],
  })

  // 5. What is shown and what is hidden.
  observations.push({
    looked: 'where prices appear',
    where: material.pages.map((page) => page.page).join(', '),
    found: `prices on ${material.shown.pagesWithPrices.join(', ') || 'no page'}; none on ${material.shown.pagesWithoutPrices.join(', ') || 'no page'}`,
    lines: [],
  })

  // 6. Measured absences: what was looked for, where, and that it was not there.
  if (menu && material.occasions.absent.length > 0) {
    absences.push({
      looked: `the occasion words ${material.occasions.absent.join(', ')}`,
      where: `${menu.url} (headings, navigation, calls to action)`,
      found: 'not present',
      lines: [],
    })
  }
  if (menu && material.occasions.named.length === 0) {
    absences.push({
      looked: 'any named occasion a customer can buy for',
      where: `${menu.url}`,
      found: 'none of family, group, celebration, office appear in the offer',
      lines: [],
    })
  }
  const hasStartHere = /start here|start your order|first order|recommended|most popular|best ?seller|fan favourite/i
  if (menu && !menu.lines.some((line) => hasStartHere.test(line.text)) && !menu.headings.some((heading) => hasStartHere.test(heading))) {
    absences.push({
      looked: 'a recommended order or a start-here path',
      where: `${menu.url} (headings, product names and published lines)`,
      found: 'not present',
      lines: [],
    })
  }
  if (home && home.callsToAction.length === 0) {
    absences.push({
      looked: 'a call to action in the page body',
      where: home.url,
      found: 'none; the only route is the navigation item Order',
      lines: [],
    })
  }

  const readings: Reading[] = []
  if (arabic === 0 && latin > 0) {
    readings.push({
      reading:
        'The Egypt site speaks only in the brand\'s English voice. That is a reading of the material: the pages are English and the origin story they tell is the Dubai one.',
      restsOn: [0, 2],
    })
  }
  if (menu && menu.prices.length > 6) {
    readings.push({
      reading: `The menu asks the customer to choose before it helps them choose: ${menu.prices.length} prices across ${menu.headings.length} headings, with no recommended order.`,
      restsOn: [1],
    })
  }
  if (material.occasions.absent.length > 0) {
    readings.push({
      reading:
        'The offer is built for one person ordering one item. Group and family eating exist in the product range but not in the way the menu is organised.',
      restsOn: [1],
    })
  }

  if (!about) limits.push('No about page was read, so the origin story is not in this material.')
  if (material.pages.every((page) => page.prices.length === 0)) limits.push('No price appears on any page read.')

  return { observations, readings, absences, limits }
}

/**
 * The writer's second contract: substantiate an argument that is already named.
 *
 * The model is not asked to find the strategy. It is given the activated candidate
 * arguments, the facts that activated them, and the lines it may quote, and it has
 * to decide which few are worth arguing and fill each one in plain words.
 */
export const ARGUMENT_CONTRACT = `
You are writing a brand audit for the owner of a small food business in Egypt. The reader is not a specialist: every sentence must land on one reading, and every sentence must be repeatable out loud to someone else.

Below are candidate arguments that the pages have already activated, each with the measured facts that activated it and the lines you may quote. You do not invent strategy and you do not add facts.

Structure, and these four levels must never repeat each other:
- verdict: the one decision the whole audit turns on. A sentence about this business, not a list of topics.
- sections: four or five. Cover every activated argument: group related ones in the same section, never drop one that stands.
- section verdict: what that section proves, in one sentence a client could repeat. Different from the report verdict and different from any finding's tension.
- finding observation: the specific claim about this site, in plain words.
- finding tension: the strategic idea underneath it, the general truth this site is an example of.

Rules, all hard:
1. No two of those sentences may be identical, and no finding may repeat its section's verdict.
2. A finding argues about what the brand communicates. A technical check is support underneath it, never the finding.
3. "quote" must be copied exactly from that argument's quotable lines. For an absence, leave quote empty and fill "absence".
4. The cost must be specific to this brand and this page: what this customer does instead, in their situation, and what that costs this business. Banned because they fit any brand: "loses trust", "loses loyalty", "chooses a competitor", "reduces revenue", "misses growth".
5. No hedging: not "may", "might", "could". No numbers you were not given.
6. "fix" is what to author or decide, in the brand's terms. Never a tag, never a tool.
7. Do not write what the brand believes or intends.
8. Every section carries a governance line: the rule that section sets for the brand from now on, written as an instruction ("Every new product name is written in Egyptian Arabic first.").
9. Banned words: funnel, conversion, CTA, UX, UI, SEO, engagement, optimise, bounce, cart.

Answer with JSON only:
{"verdict":string,"sections":[{"name":string,"verdict":string,"governance":string,"findings":[{"argumentId":string,"observation":string,"quote":string,"page":string,"interpretation":string,"tension":string,"consequence":string,"mechanism":string,"fix":string,"priority":"critical"|"high"|"medium","absence":{"lookedFor":string,"where":string,"found":"not present"}|null}]}],"next_step":string}
`

export interface WriterFinding {
  observation: string
  quote: string
  page: string
  interpretation: string
  tension: string
  consequence: string
  mechanism: string
  fix: string
  priority: 'critical' | 'high' | 'medium'
  /** Set only when the finding argues something is not there. */
  absence?: { lookedFor: string; where: string; found: 'not present' }
}

export interface WriterSection {
  name: string
  verdict: string
  governance: string
  findings: WriterFinding[]
}

export interface WriterReport {
  sections: WriterSection[]
  verdict: string
  next_step: string
}

/**
 * The contract the writer is held to.
 *
 * A finding is one object with all eight parts. If a part is missing the finding
 * is not a finding: it does not render, and the report says so in its own list.
 */
export const WRITER_CONTRACT = `
You are writing a brand audit for the owner of a small food business in Egypt. The reader is not a specialist: every sentence must be understood on one reading.

You are given material pulled off the brand's own published pages: the lines it publishes, the headings of its menu, the prices it shows, the links and the route it offers, and which language it speaks. You may use nothing else. You may not invent a fact, a number, a competitor, a customer, or what the brand intends.

Rules, all of them hard:
1. A finding argues about what the brand communicates, never about tags or page source. A technical check is support underneath an argument, never the argument.
2. Every finding that argues something present quotes one QUOTABLE LINE exactly as published. An absence finding leaves "quote" empty and fills "absence" instead. Headings, price lists and links are counted facts: use them in observations and absences, never as a quote.
3. An absence may be argued only when it was measured: name what was looked for, where it was looked for, and that it was not there.
4. State what the brand publishes as fact. Label any reading of it as a reading ("this reads as", "what a customer meets here is"). Never write what the brand believes or intends.
5. Plain words only. No "funnel", "conversion", "CTA", "UX", "SEO", "engagement", "optimise". Name the thing in the words a shopkeeper would use.
6. Each finding carries: the observation, the quote, the page, the interpretation, the tension (what the brand does versus what it says), the consequence for the customer, the mechanism (how that costs money), and the fix - written as what to author or decide, not which tag to add.
7. A section verdict is an argument that decides the section. It is not a finding's title. The next step is different again: the single thing to do first.
8. The quote must be the line the finding is about: the sentence that proves the observation. Never a line that merely mentions the topic.
9. The mechanism is a customer action, not a metric: what the customer does instead, and what the business loses because of it. No bounce rates, no carts, no conversion, no numbers you were not given.
10. No hedging: not "may", "might", "could". Say what happens.
11. When a finding argues something is absent, include an "absence" object naming what you looked for and where you looked, with found set to "not present". Without it, the finding is not printed.

Return JSON only, with this shape:
{"sections":[{"name":string,"verdict":string,"governance":string,"findings":[{"observation":string,"quote":string,"page":string,"interpretation":string,"tension":string,"consequence":string,"mechanism":string,"fix":string,"priority":"critical"|"high"|"medium"}]}],"verdict":string,"next_step":string}
`

/** The material, laid out for the model to argue from. */
export function buildWriterPrompt(material: BrandMaterial, interpretation: BrandInterpretation): string {
  const pageBlocks = material.pages.map((page) => {
    // The prompt is kept to the lines that carry an argument; the rest of the
    // material stays in the JSON the report is built from.
    const lines = page.lines
      .slice(0, 24)
      .map((line) => `- ${line.text}`)
      .join('\n')
    return [
      `PAGE ${page.page} (${page.url})`,
      `QUOTABLE LINES - the only text you may put in "quote", copied exactly:`,
      lines || '- (none)',
      `NOT QUOTABLE - counted facts, for observations and absences only:`,
      `  title: ${page.title}`,
      `  description: ${page.description}`,
      `  headings: ${page.headings.join(' | ')}`,
      `  prices: ${page.prices.join(' | ') || 'none'}`,
      `  links: ${page.nav.slice(0, 12).map((link) => `${link.text} -> ${link.href}`).join(' | ')}`,
    ].join('\n')
  })

  const observed = interpretation.observations
    .map((item) => `- ${item.looked} at ${item.where}: ${item.found}`)
    .join('\n')
  const absences = interpretation.absences
    .map((item) => `- looked for ${item.looked} at ${item.where}: ${item.found}`)
    .join('\n')
  const readings = interpretation.readings.map((item) => `- ${item.reading}`).join('\n')

  return [
    WRITER_CONTRACT,
    `\nMATERIAL\n${pageBlocks.join('\n\n')}`,
    `\nWHAT THE PASS COUNTED\n${observed}`,
    `\nWHAT THE PASS LOOKED FOR AND DID NOT FIND\n${absences || '- nothing measured as absent'}`,
    `\nCANDIDATE READINGS (yours to accept, sharpen or reject; never to state as the brand's intent)\n${readings}`,
    interpretation.limits.length ? `\nWHAT THIS PASS COULD NOT SEE\n${interpretation.limits.join('\n')}` : '',
    `\nWrite three to five sections. Each section holds two to four findings. Quote only from the published lines above.`,
  ].join('\n')
}

export interface ValidationIssue {
  where: string
  problem: string
}

/** A finding that passed, with the weaknesses the critic wants fixed. */
export interface KeptFinding extends WriterFinding {
  warnings: string[]
  /** The section the writer put it in, so the report can group without guessing. */
  section: string
}

function normalise(text: string): string {
  return text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase()
}

const REQUIRED: (keyof WriterFinding)[] = [
  'observation',
  'quote',
  'page',
  'interpretation',
  'tension',
  'consequence',
  'mechanism',
  'fix',
]

/**
 * The deterministic check a finding has to pass before it can be printed.
 *
 * Every field present, the quote found verbatim in the page it names, the language
 * plain, and no claim about what the brand intends.
 */
/** What the argument library knows about each argument, so the critic can hold the
 *  writer to it: the lines that argument accepts, and the absence it measured. */
export interface ArgumentContext {
  quotes: Map<string, Set<string>>
  absences: Map<string, { lookedFor: string; where: string }>
  /** The measured facts behind each argument, so a stated number can be checked. */
  facts?: Map<string, string[]>
}

export function validateReport(
  report: WriterReport,
  material: BrandMaterial,
  context?: ArgumentContext,
): { ok: KeptFinding[]; rejected: ValidationIssue[] } {
  const ok: KeptFinding[] = []
  const rejected: ValidationIssue[] = []
  // The four levels have different jobs, so none of them may repeat another.
  const sentence = (text: string | undefined) => normalise(text ?? '')
  const reportVerdict = sentence(report.verdict)
  const tensionSeen = new Set<string>()
  for (const section of report.sections ?? []) {
    const sectionVerdict = sentence(section.verdict)
    if (!String(section.governance ?? '').trim()) {
      rejected.push({ where: section.name ?? '(section)', problem: 'the section carries no governance line' })
    }
    for (const finding of section.findings ?? []) {
      const label = finding.observation?.slice(0, 60) || '(no observation)'
      // The library already measured the absence. When the writer left it out, the
      // measured fact is put back rather than the finding thrown away.
      const argumentId = (finding as unknown as { argumentId?: string }).argumentId ?? ''
      const defaultAbsence = context?.absences.get(argumentId)
      const absence =
        normaliseAbsence(finding) ?? (defaultAbsence ? { ...defaultAbsence, found: 'not present' as const } : undefined)
      finding.absence = absence
      const required = REQUIRED.filter((key) => key !== 'quote' || !absence)
      const missing = required.filter((key) => !String(finding[key] ?? '').trim())
      if (missing.length > 0) {
        rejected.push({ where: label, problem: `missing ${missing.join(', ')}` })
        continue
      }
      // The quote is matched against the published lines of every page read, and the
      // page printed with it is the page it was actually found on.
      const quotedOn = finding.quote
        ? material.pages.find((entry) => entry.lines.some((line) => normalise(line.text) === normalise(finding.quote)))
        : undefined
      if (finding.quote && !quotedOn) {
        rejected.push({ where: label, problem: 'the quote is not a published line on any page read' })
        continue
      }
      if (quotedOn) finding.page = quotedOn.page
      const page = material.pages.find((entry) => entry.page === finding.page || entry.url === finding.page)
      if (!page) {
        rejected.push({ where: label, problem: `names a page that was not read: ${finding.page}` })
        continue
      }
      if (
        finding.tension &&
        (sentence(finding.tension) === sectionVerdict || sentence(finding.tension) === reportVerdict)
      ) {
        rejected.push({ where: label, problem: 'its tension repeats the verdict instead of adding to it' })
        continue
      }
      if (finding.tension && tensionSeen.has(sentence(finding.tension))) {
        rejected.push({ where: label, problem: 'it carries the same tension as another finding' })
        continue
      }
      // No number may appear that the pass did not count. An invented figure is the
      // fastest way for a report to lose a client's trust.
      const given = new Set(
        (context?.facts?.get(argumentId) ?? []).flatMap((fact) => fact.match(/\d+(?:[.,]\d+)?/g) ?? []),
      )
      const stated = `${finding.consequence} ${finding.mechanism} ${finding.fix}`.match(/\d+(?:[.,]\d+)?/g) ?? []
      const invented = stated.filter((number) => !given.has(number))
      if (invented.length > 0) {
        rejected.push({ where: label, problem: `states a number the pass did not measure: ${invented.join(', ')}` })
        continue
      }
      if (GENERIC_COST.test(`${finding.consequence} ${finding.mechanism}`)) {
        rejected.push({ where: label, problem: 'its cost would fit any brand: it names no situation and no page' })
        continue
      }
      if (JARGON.test(`${finding.observation} ${finding.consequence} ${finding.mechanism} ${finding.fix}`)) {
        rejected.push({ where: label, problem: 'uses specialist jargon' })
        continue
      }
      const warnings: string[] = []
      if (/\b(may|might)\b/i.test(`${finding.consequence} ${finding.mechanism}`)) {
        warnings.push('hedges with "may" or "might" where it could say what happens')
      }
      const isAbsence = Boolean(absence) || /\b(no|not|none|never|absent|missing|without)\b/i.test(finding.observation)
      if (isAbsence && !absence) {
        rejected.push({ where: label, problem: 'argues an absence without naming what was looked for' })
        continue
      }
      const accepted = context?.quotes.get(argumentId)
      if (accepted && finding.quote && !accepted.has(normalise(finding.quote))) {
        rejected.push({ where: label, problem: 'the quote is not one of the lines this argument accepts' })
        continue
      }
      const observationWords = new Set(
        finding.observation
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((word) => word.length > 3),
      )
      const quoteWords = finding.quote
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length > 3)
      const shared = quoteWords.filter((word) => observationWords.has(word)).length
      if (!isAbsence && !accepted && shared < 2) {
        rejected.push({ where: label, problem: 'the quote does not prove the observation' })
        continue
      }
      if (/\b(the brand|they) (believes?|thinks?|intends?|wants? to)\b/i.test(finding.interpretation)) {
        rejected.push({ where: label, problem: "claims to know the brand's intent" })
        continue
      }
      const duplicate = ok.find((kept) => {
        const words = (text: string) =>
          new Set(
            text
              .toLowerCase()
              .replace(/[^a-z0-9\s]/g, ' ')
              .split(/\s+/)
              .filter((word) => word.length > 3),
          )
        const a = words(kept.observation)
        const b = words(finding.observation)
        let common = 0
        for (const word of b) if (a.has(word)) common += 1
        return common >= 3 && common / Math.min(a.size, b.size) >= 0.6
      })
      if (duplicate) {
        rejected.push({ where: label, problem: `says the same thing as "${duplicate.observation.slice(0, 40)}"` })
        continue
      }
      if (finding.tension) tensionSeen.add(sentence(finding.tension))
      ok.push({ ...finding, warnings, section: section.name ?? '' })
    }
  }
  return { ok, rejected }
}

/** The writer sometimes answers "absence" as a sentence instead of an object. */
function normaliseAbsence(finding: WriterFinding): { lookedFor: string; where: string; found: 'not present' } | undefined {
  const raw = finding.absence as unknown
  if (!raw) return undefined
  if (typeof raw === 'string') return { lookedFor: raw, where: finding.page, found: 'not present' }
  const value = raw as { lookedFor?: string; where?: string }
  if (!value.lookedFor) return undefined
  return { lookedFor: value.lookedFor, where: value.where ?? finding.page, found: 'not present' }
}

/** The prompt that hands the model the activated arguments and the lines it may quote. */
export function buildArgumentPrompt(
  material: BrandMaterial,
  activated: {
    argument: { id: string; tension: string; section: string; fixShape: string }
    facts: string[]
    quotes: { text: string; page: string }[]
  }[],
  checks: { label: string; state: string; detail: string; evidenceUrl: string | null }[] = [],
): string {
  const blocks = activated.map((entry, index) => {
    const quotes = entry.quotes
      .slice(0, 10)
      .map((line) => `    - "${line.text}" (${line.page})`)
      .join('\n')
    return [
      `ARGUMENT ${index + 1} - id: ${entry.argument.id} - section: ${entry.argument.section}`,
      `  tension: ${entry.argument.tension}`,
      `  the pages activated it because:`,
      ...entry.facts.map((fact) => `    - ${fact}`),
      `  fix shape: ${entry.argument.fixShape}`,
      `  quotable lines for this argument:`,
      quotes || '    (none - this argument is an absence)',
    ].join('\n')
  })

  const supporting = checks
    .filter((check) => check.state === 'fail')
    .map((check) => `- ${check.label}: ${check.detail} (${check.evidenceUrl ?? 'no page'})`)

  return [
    ARGUMENT_CONTRACT,
    `\nPAGES READ: ${material.pages.map((page) => `${page.page} (${page.url})`).join(', ')}`,
    `\nTHE ACTIVATED ARGUMENTS\n${blocks.join('\n\n')}`,
    supporting.length ? `\nTECHNICAL CHECKS THAT FAILED - support only, never a finding of their own\n${supporting.join('\n')}` : '',
    `\nWrite the findings now.`,
  ].join('\n')
}
