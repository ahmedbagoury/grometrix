/**
 * The argument library.
 *
 * A brand audit is a handful of arguments, and an argument is only worth making
 * when the pages activate it and there is a line that proves it. Each candidate
 * below names one tension, the measurable conditions that activate it, the lines it
 * will accept as proof, and the shape of the fix.
 *
 * The writer's job is to choose the few that matter and fill them. It does not
 * invent arguments, and it does not go looking for a quote: the candidate says
 * which lines count as evidence, and a candidate with no acceptable line is argued
 * from its measured absence alone, with no quote at all.
 *
 * Adding a candidate: copy a block, give it an id, write the tension as a sentence
 * a client could repeat, name its conditions and the lines it accepts. A new
 * condition is one entry in `checkCondition`.
 */

import type { BrandMaterial, PublishedLine } from './brandMaterial'
import type { BrandInterpretation } from './brandWriter'

export type ConditionId =
  | 'no-local-language'
  | 'prices-many'
  | 'prices-on-one-page-only'
  | 'no-recommended-order'
  | 'occasion-absent'
  | 'origin-not-in-market'
  | 'places-before-products'
  | 'claim-never-proved'
  | 'no-body-call-to-action'
  | 'menu-without-guidance'
  | 'brand-describes-itself-not-the-customer'
  | 'order-page-read'
  | 'order-terms-absent'

export interface ConditionResult {
  activated: boolean
  /** The measured fact, in the report's own words. Never a guess. */
  fact: string
}

export interface CandidateArgument {
  id: string
  section: 'Identity' | 'Offer' | 'Journey' | 'Proof' | 'Language'
  /** The tension, as a sentence a client could repeat to a colleague. */
  tension: string
  /** The argument's own title in Arabic. Authored, never machine-translated. */
  titleAr?: string
  /** The heading line: the card's title, in both languages. */
  heading?: string
  /** The sentence under the heading: what the client says out loud. */
  sentence?: string
  sentenceAr?: string
  /**
   * Two arguments with the same angle are the same finding to a reader. At most one
   * per angle reaches the report; the weaker one becomes support inside the stronger.
   */
  angle?: string
  /** Every condition here must hold. */
  activates: { check: ConditionId; value?: string }[]
  /**
   * The lines this argument accepts as proof. A quote that does not match is not
   * evidence for this argument, however close it sits on the page.
   */
  accepts: { lines?: RegExp; headings?: RegExp; pages?: string[] }
  /** Supporting facts the same finding may state, from conditions already measured. */
  supports?: { check: ConditionId; value?: string }[]
  fixShape: string
  /** Higher is argued earlier when more candidates activate than the report can hold. */
  weight: number
  /** What was looked for, when this argument is argued from a measured absence. */
  absenceLabel: string
  source: string
}

const OCCASION_WORDS: Record<string, RegExp> = {
  family: /\b(family|families|kids|children)\b/i,
  group: /\b(group|groups|sharing|share|table|friends|together)\b/i,
  occasion: /\b(birthday|celebration|party|catering|event|events)\b/i,
  office: /\b(office|lunch break|corporate|team)\b/i,
}

const ORDER_WORDS = /start here|start your order|first order|recommended|most popular|best ?seller|fan favourite|signature/i
const PLACE_WORDS = /\b(location|locations|branch|branches|find us|mall|street|city)\b/i

/** Product and offer lines: what a menu says about its own food. */
export const OFFER_LINE =
  /\b(patty|bun|sauce|sando|tenders|topping|toppings|build your own|plant-based|combo|meal for|with a side|heat level|add-on)\b/i
/** Lines about where the brand comes from, or the voice it speaks in. */
export const ORIGIN_LINE = /\b(homegrown|our home|born in|founded in|started in|dxb|dubai)\b/i
/** Lines where the brand makes a claim about itself. */
export const CLAIM_LINE = /\b(fresh|clean|no hormones|no preservatives|homemade|legendary|award|relentless|simple)\b/i

export function checkCondition(
  id: ConditionId,
  material: BrandMaterial,
  _interpretation: BrandInterpretation,
  value?: string,
): ConditionResult {
  const menu = material.pages.find((page) => page.page === 'menu')
  const home = material.pages.find((page) => page.page === 'home')
  const arabic = material.pages.reduce((total, page) => total + page.script.arabic, 0)
  const latin = material.pages.reduce((total, page) => total + page.script.latin, 0)
  const claims = material.claims
  // A menu is only a menu when it lists product headings and prices together.
  const realMenu = Boolean(menu) && menu!.headings.length >= 5 && menu!.prices.length >= 3

  switch (id) {
    case 'no-local-language': {
      return {
        activated: arabic === 0 && latin > 0,
        fact: `${arabic} Arabic characters and ${latin} Latin letters across ${material.pages.length} pages`,
      }
    }
    case 'prices-many': {
      const count = menu?.prices.length ?? 0
      return { activated: count >= 8, fact: `${count} prices on the menu page` }
    }
    case 'prices-on-one-page-only': {
      const withPrices = material.shown.pagesWithPrices
      return {
        activated: withPrices.length === 1 && material.pages.length > 2,
        fact: `prices on ${withPrices.join(', ') || 'no page'}; none on ${material.shown.pagesWithoutPrices.join(', ')}`,
      }
    }
    case 'no-recommended-order': {
      const text = [menu?.headings.join(' ') ?? '', ...(menu?.lines.map((line) => line.text) ?? [])].join(' ')
      return {
        activated: realMenu && !ORDER_WORDS.test(text),
        fact: `no recommended order, start-here path or best-seller marker on ${menu?.url ?? 'the menu'}`,
      }
    }
    case 'occasion-absent': {
      const words = value ? OCCASION_WORDS[value] : undefined
      const offerText = [
        ...(menu?.headings ?? []),
        ...(menu?.nav.map((link) => link.text) ?? []),
        ...(menu?.callsToAction ?? []),
      ].join(' ')
      return {
        activated: realMenu && Boolean(words) && !words!.test(offerText),
        fact: `no ${value ?? 'occasion'} wording in the menu headings, navigation or calls to action`,
      }
    }
    case 'origin-not-in-market': {
      const origin = claims.find((line) => ORIGIN_LINE.test(line.text) && /\b(dxb|dubai|uae|abu dhabi)\b/i.test(line.text))
      const egypt = material.pages.some((page) =>
        /(\begypt|\begyptian|\bcairo\b|\/eg\/|\/eg$)/i.test(`${page.url} ${page.title} ${page.description}`),
      )
      return {
        activated: Boolean(origin) && egypt,
        fact: origin
          ? `the brand's own line on its Egypt site: "${origin.text}" (${origin.page})`
          : 'no origin line found in the material',
      }
    }
    case 'places-before-products': {
      const placeLines = (home?.lines ?? []).filter((line) => PLACE_WORDS.test(line.text)).length
      const productLines = (home?.lines ?? []).filter((line) => OFFER_LINE.test(line.text)).length
      return {
        activated: placeLines > productLines,
        fact: `${placeLines} published lines on the home page name a place, against ${productLines} that name the food or the order`,
      }
    }
    case 'claim-never-proved': {
      const claim = claims.find((line) => CLAIM_LINE.test(line.text))
      const claimPage = material.pages.find((page) => page.page === claim?.page)
      const proved = (claimPage?.lines ?? []).some(
        (line) =>
          line.text !== claim?.text &&
          /\b(farm|farms|grown|grower|supplier|sourced from|nutrition|per 100g|allergen table|traceable)\b/i.test(line.text),
      )
      return {
        activated: Boolean(claim) && !proved,
        fact: claim
          ? `the claim: "${claim.text.slice(0, 120)}" (${claim.page}), with no line on that page showing the ingredients, the source or the proof behind it`
          : 'no claim line found',
      }
    }
    case 'no-body-call-to-action': {
      const asked = (home?.lines ?? []).some((line) =>
        /\b(order now|start (your )?order|order online|order here|tap to order)\b/i.test(line.text),
      )
      return {
        activated: Boolean(home) && !asked,
        fact: `no sentence on ${home?.url ?? 'the home page'} asks the customer to order`,
      }
    }
    case 'menu-without-guidance': {
      const headings = menu?.headings.length ?? 0
      const prices = menu?.prices.length ?? 0
      return {
        activated: realMenu && prices >= 8 && headings >= 6,
        fact: `${headings} headings and ${prices} prices on the menu, with no guidance on what to order first`,
      }
    }
    case 'brand-describes-itself-not-the-customer': {
      const about = material.pages.find((page) => page.page === 'about')
      const self = (about?.lines ?? []).filter((line) => /\b(we|our)\b/i.test(line.text)).length
      const customer = (about?.lines ?? []).filter((line) => /\byou\b/i.test(line.text)).length
      return {
        activated: self >= 5 && customer <= 1,
        fact: `the about page says "we" or "our" in ${self} lines and "you" in ${customer}`,
      }
    }
    case 'order-page-read': {
      const order = material.pages.find((page) => /order/i.test(page.page) || /\/order\b/i.test(page.url))
      return {
        activated: Boolean(order),
        fact: order ? `the ordering page was read: ${order.url}` : 'the ordering page was not read in this pass',
      }
    }
    case 'order-terms-absent': {
      const order = material.pages.find((page) => /order/i.test(page.page) || /\/order\b/i.test(page.url))
      const text = order ? [order.title, order.description, ...order.lines.map((line) => line.text)].join(' ') : ''
      const hasDelivery = /\b(deliver|delivery|minute|min|within|time slot|window)\b/i.test(text)
      const hasMinimum = /\b(minimum|min\.? order|order over|free delivery over)\b/i.test(text)
      const hasPayment = /\b(cash|card|visa|mastercard|wallet|payment|pay on|instalment|installment)\b/i.test(text)
      const missing = [!hasDelivery && 'a delivery time', !hasMinimum && 'a minimum order', !hasPayment && 'a payment method']
        .filter(Boolean)
        .join(', ')
      return {
        activated: Boolean(order) && missing.length > 0,
        fact: order
          ? `${order.url} names none of: ${missing}`
          : 'the ordering page was not read, so nothing is claimed about its terms',
      }
    }
    default:
      return { activated: false, fact: '' }
  }
}

export const ARGUMENT_LIBRARY: CandidateArgument[] = [
  {
    id: 'local-expression-carried',
    heading: 'The local voice is borrowed, not written',
    sentence: "The site speaks in the global brand's voice, and never wrote a local one for itself.",
    sentenceAr: 'الموقع يتحدث بلسان العلامة العالمية، ولم يكتب لنفسه صوتًا محليًا.',
    angle: 'voice',

    titleAr: 'الصوت المحلي مستعار، لا مكتوب',
    section: 'Language',
    tension:
      'The local expression is carried, not authored: the Egypt site speaks in the brand\'s English voice and tells the brand\'s origin story, so the identity travels and the relationship does not.',
    activates: [{ check: 'no-local-language' }],
    accepts: { lines: ORIGIN_LINE, pages: ['home', 'about'] },
    supports: [{ check: 'origin-not-in-market' }],
    fixShape:
      'Author the Egyptian layer once and reuse it: service replies, FAQs, ordering guides and product names written in an Egyptian voice, not translated into one. Keep the origin, add the reason it matters here.',
    weight: 10,
    absenceLabel: 'Egyptian wording in navigation, headings, product names or service copy',
    source: 'The hand-written PICKL audit, identity section (two arguments merged: local expression, and origin before relevance).',
  },
  {
    id: 'first-order-is-the-barrier',
    heading: 'The first order is the obstacle, not the price',
    sentence: 'A menu this size with no starting point asks the customer to be a regular before they order once.',
    sentenceAr: 'قائمة بهذا الحجم بلا نقطة بداية تطلب من العميل أن يكون زبونًا معتادًا قبل أن يطلب مرة واحدة.',
    angle: 'entry',

    titleAr: 'العائق هو الطلب الأول، لا السعر',
    section: 'Offer',
    tension:
      'The first order is the barrier, not the price: the menu asks the customer to already be a regular, and it keeps the number that decides the order on one page.',
    activates: [{ check: 'menu-without-guidance' }, { check: 'no-recommended-order' }],
    accepts: { lines: OFFER_LINE, headings: OFFER_LINE, pages: ['menu'] },
    supports: [{ check: 'prices-on-one-page-only' }],
    fixShape:
      'Build a guided first order: three named orders, what is in each and what it costs, at the top of the menu, and carry a starting price to the pages that ask for the order.',
    weight: 9,
    absenceLabel: 'a recommended first order, start-here path or best-seller marker',
    source: 'The hand-written PICKL audit, offer section (three supports merged into one argument).',
  },
  {
    id: 'group-occasion-invisible',
    heading: 'The occasion is missing from the menu',
    sentence: 'The items can fill a table; the words speak to one person.',
    sentenceAr: 'الأصناف تكفي طاولة كاملة، والكلام موجّه لشخص واحد.',
    angle: 'occasion',

    titleAr: 'المناسبة غائبة عن القائمة',
    section: 'Offer',
    tension:
      'The occasion the brand sells is invisible on the menu: the range can feed a table, the offer only speaks to one person.',
    activates: [
      { check: 'occasion-absent', value: 'group' },
      { check: 'occasion-absent', value: 'family' },
    ],
    accepts: { headings: OFFER_LINE, lines: /\b(little|kids|family|sharing|platter|meal for|bundle)\b/i, pages: ['menu'] },
    fixShape:
      'Name the occasion in the work: family and group formats with the path for four people made obvious, in the words the customer uses.',
    weight: 8,
    absenceLabel: 'family, group or sharing wording in the menu headings, navigation or calls to action',
    source: 'The hand-written PICKL audit, offer section.',
  },
  {
    id: 'shows-where-before-what',
    heading: 'The map before the plate',
    sentence: 'The site shows where the brand is before it shows what it sells.',
    sentenceAr: 'الموقع يعرض أين توجد العلامة قبل أن يعرض ما تبيعه.',
    angle: 'place',

    titleAr: 'الخريطة قبل الطبق',
    section: 'Journey',
    tension: 'The site shows where the brand is before it shows what it sells.',
    activates: [{ check: 'places-before-products' }],
    accepts: { lines: /\b(location|branch|mall|street|city|find us)\b/i, pages: ['home'] },
    fixShape:
      'Lead with the food and the first order, then the places: the map is proof the brand is real, not the reason to buy.',
    weight: 7,
    absenceLabel: 'the food and the order on the home page before the list of places',
    source: 'The hand-written PICKL audit, journey section.',
  },
  {
    id: 'claim-never-proved',
    heading: 'A promise without proof',
    sentence: 'The brand makes the claim and never proves it on the page where it made it.',
    sentenceAr: 'العلامة تطلق الادعاء ولا تُثبته في الصفحة التي أطلقته فيها.',
    angle: 'proof',

    titleAr: 'وعد بلا دليل',
    section: 'Proof',
    tension: 'The brand makes a claim it never proves on the page that makes it.',
    activates: [{ check: 'claim-never-proved' }],
    accepts: { lines: CLAIM_LINE, pages: ['home', 'about'] },
    fixShape:
      'Put the proof beside the claim: what is in it, where it comes from, who makes it, on the same page as the sentence.',
    weight: 7,
    absenceLabel: 'ingredients, sourcing or any proof on the page that makes the freshness claim',
    source: 'The hand-written PICKL audit, proof section.',
  },
  {
    id: 'brand-talks-about-itself',
    heading: 'The brand describes itself, not the customer',
    sentence: 'The page talks about the company where it should talk about the customer.',
    sentenceAr: 'الصفحة تتحدث عن الشركة حيث يجب أن تتحدث عن العميل.',
    angle: 'voice',

    titleAr: 'العلامة تصف نفسها، لا العميل',
    section: 'Identity',
    tension: 'The brand describes itself where it should describe the customer.',
    activates: [{ check: 'brand-describes-itself-not-the-customer' }],
    accepts: { lines: /\b(we|our)\b/i, pages: ['about'] },
    fixShape:
      'Rewrite the about page from the customer\'s side of the counter: what they get, in their words, with the brand\'s story as the reason it is true.',
    weight: 5,
    absenceLabel: 'lines on the about page written to the customer rather than about the brand',
    source: 'Built while designing this library.',
  },
]

export interface ActivatedArgument {
  argument: CandidateArgument
  /** The facts that activated it, plus its supports. */
  facts: string[]
  /** The lines it accepts as proof. Empty means it is argued from absence alone. */
  quotes: PublishedLine[]
  /** Ordering score: weight plus how many conditions it has behind it. */
  score: number
}

/** The lines a candidate accepts, from anywhere in the material. */
function acceptedLines(material: BrandMaterial, argument: CandidateArgument): PublishedLine[] {
  const scope = argument.accepts.pages
    ? material.pages.filter((page) => argument.accepts.pages!.includes(page.page))
    : material.pages
  const all = scope.flatMap((page) => page.lines)
  const matching = all.filter((line) => argument.accepts.lines?.test(line.text))
  // A heading is not a quotable line on its own, but it proves what the offer is.
  const headings = scope.flatMap((page) =>
    page.headings.filter((heading) => argument.accepts.headings?.test(heading)).map((heading) => ({ text: heading, page: page.page, heading })),
  )
  const seen = new Set<string>()
  const out: PublishedLine[] = []
  for (const line of [...matching, ...headings]) {
    const key = line.text.toLowerCase().slice(0, 60)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(line)
  }
  return out
}

/** Which arguments the material activates, ranked, with their evidence. */
export function activatedArguments(
  material: BrandMaterial,
  interpretation: BrandInterpretation,
  library: CandidateArgument[] = ARGUMENT_LIBRARY,
): ActivatedArgument[] {
  const out: ActivatedArgument[] = []
  for (const argument of library) {
    const primary = argument.activates.map((activation) =>
      checkCondition(activation.check, material, interpretation, activation.value),
    )
    if (!primary.every((result) => result.activated)) continue
    const supportResults = (argument.supports ?? []).map((support) =>
      checkCondition(support.check, material, interpretation, support.value),
    )
    const facts = [...primary, ...supportResults.filter((result) => result.activated)].map((result) => result.fact)
    out.push({
      argument,
      facts,
      quotes: acceptedLines(material, argument),
      score: argument.weight + facts.length,
    })
  }
  return out.sort((a, b) => b.score - a.score)
}


/**
 * At most one argument per angle.
 *
 * Two arguments that share an angle read as the same finding twice, however
 * differently they are worded. The stronger one keeps the card; the weaker one stops
 * being a card and is noted as support instead.
 */
export function onePerAngle<T extends { angle?: string; weight: number; id: string }>(
  entries: T[],
): { kept: T[]; folded: { id: string; into: string }[] } {
  const best = new Map<string, T>()
  const folded: { id: string; into: string }[] = []
  for (const entry of entries) {
    const key = entry.angle ?? entry.id
    const current = best.get(key)
    if (!current) {
      best.set(key, entry)
      continue
    }
    if (entry.weight > current.weight) {
      best.set(key, entry)
      folded.push({ id: current.id, into: entry.id })
    } else {
      folded.push({ id: entry.id, into: current.id })
    }
  }
  const kept = [...best.values()].sort((a, b) => b.weight - a.weight)
  return { kept, folded }
}
