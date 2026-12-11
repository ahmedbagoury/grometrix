/**
 * The copy, written by the engine.
 *
 * A finding says what is wrong and what to do about it. This pass writes the line
 * the brand can publish instead, in English and in Arabic, from the pages that were
 * read. Same narrow-pass shape as the rest of the writer: one call per block for the
 * English, one for the Arabic, each checked before it is allowed into the report.
 *
 * Two rules carry most of the weight:
 * - a fact the brand has to supply is a marked placeholder, never a guess, and the
 *   report lists every placeholder under the open items it already prints;
 * - the Arabic carries the same claim as the English. If it drops a proof the
 *   English makes, it fails even when it reads well.
 */

export type Complete = (prompt: string, maxTokens?: number) => Promise<string>

export interface CopyBlock {
  /** What part of the site this is: the hero, the menu intro, the about page. */
  block: string
  /** The line that runs today, quoted from the page. */
  current: string
  /** The line to publish instead. */
  english: string
  /** The same claim in clear Modern Standard Arabic. */
  arabic: string
  /** Every fact the brand has to supply, as it is written in the brackets. */
  placeholders: string[]
}

export interface CopyPassResult {
  blocks: CopyBlock[]
  problems: string[]
}

const MARKETING =
  /\b(elevate|seamless|seamlessly|unlock|empower|leverage|robust|holistic|vibrant|curated|artisanal|elevated|reimagine|transformative|game.chang\w*|cutting.edge|world.class|best.in.class)\b/i
const PROMISE = /\b(\d+\s?%|percent|increase|boost|grow|double|triple|revenue|conversion|ROI|guarantee\w*)\b/i
/** A superlative the brand cannot prove: it is a promise wearing a compliment's clothes. */
const SUPERLATIVE = /\b(best|greatest|finest|perfect|ultimate|unbeatable|unrivalled|unmatched)\b/i
const FORMAL = /(يجب أن|ينبغي|يتعين|تجدر الإشارة|من الجدير بالذكر|بناءً على ذلك|في ضوء ما سبق)/
const DIALECT =
  /(^|\s)(مش|مفيش|بتاع|بتاعة|عشان|كده|كدا|اللي|ده|دي|دول|إحنا|احنا|حاجة|خالص|يبقى|برضه|لسه|كمان|زي|بص|هيحس|هيفتح|هيكون)(\s|$)/

/** The brand's own line, which is never translated. */
const BRAND_LINE = /simple[,.]?\s*not\s*basic/i

/** A bracket names a fact the brand hands over, never a topic to be written about. */
const TOPIC = /\b(story|stories|fact|facts|information|info|details|content|description|copy|text|idea|ideas|reason|claim|message|value|data|explanation|narrative|background|context)\b/i

const brackets = (text: string) => (text.match(/\[[^\]]+\]/g) ?? []).map((item) => item.trim())
const clean = (text: string) => text.replace(/\s+/g, ' ').trim()
const digits = (text: string) => text.match(/[0-9]+/g) ?? []

/** The English line, written from the page and the finding, never from the fix alone. */
export async function passCopyEnglish(
  complete: Complete,
  input: {
    block: string
    current: string
    finding: string
    facts: string[]
    brand: string
    requires?: string
    /** The lines and prices the page actually publishes, for this block. */
    sources?: string[]
    /** Every price the page prints, already bound to the item it sits beside. */
    bindings?: { name: string; price: string }[]
  },
): Promise<{ value: string; problem?: string }> {
  let failed = 'empty answer'
  for (let attempt = 0; attempt < 3; attempt++) {
    const answer = await complete(
      [
        'You write the line a brand should publish, replacing a line it publishes today.',
        `THE BRAND: ${input.brand}`,
        `THE PART OF THE SITE: ${input.block}`,
        `THE LINE TODAY: ${input.current || '(nothing is published here)'}`,
        `WHY IT FAILS: ${input.finding}`,
        input.requires ? `WHAT THIS BLOCK HAS TO CARRY: ${input.requires}` : '',
        `WHAT WAS MEASURED ON THE SITE: ${input.facts.join(' | ')}`,
        input.sources && input.sources.length
          ? `WHAT THE PAGE ITSELF PUBLISHES, use these rather than bracketing them:\n${input.sources.join('\n')}`
          : 'NOTHING ON THE PAGE GIVES THIS BLOCK ITS CONTENT: every fact it needs has to be a bracket.',
        'Write the replacement in one or two short sentences of US English. Concrete, active, a shop owner could say it out loud.',
        'Never invent an ingredient, a number, a source, a maker or a promise. Where the brand must supply a fact, name that fact inside square brackets, in the words this brand would use for it. The bracket says what the brand must supply; it is never a place to put something you do not know.',
        'Do not carry a bracket into a block that does not need one. A line that is all brackets says nothing.',
        'A bracket is a noun, never the subject and never the verb: the sentence has to read as a sentence with the bracket empty. Never open the line with a bracket.',
        `Banned: marketing filler (${'elevate, seamless, unlock, empower, leverage, robust, holistic, curated, artisanal'}), any promised outcome, and any number that is not in what was measured.`,
        attempt > 0 ? 'Your last answer broke a rule above. Write it again, plainer and shorter.' : '',
        'Answer with the line only.',
      ]
        .filter(Boolean)
        .join('\n'),
      220,
    )
    const value = clean(answer)
    if (!value) {
      failed = 'empty answer'
      continue
    }
    if (MARKETING.test(value)) {
      failed = 'marketing filler'
      continue
    }
    if (PROMISE.test(value)) {
      failed = 'a promised outcome'
      continue
    }
    if (SUPERLATIVE.test(value)) {
      failed = 'a superlative the brand cannot prove'
      continue
    }
    if (value.trimStart().startsWith('[')) {
      failed = 'a bracket used as the subject of the sentence'
      continue
    }
    if (/\[[^\]]+\]\s+(is|are|was|were|will be)\b/i.test(value)) {
      failed = 'a bracket carrying the verb'
      continue
    }
    if (brackets(value).length > 2) {
      failed = 'more than two brackets in one line'
      continue
    }
    const topic = brackets(value).find((item) => TOPIC.test(item))
    if (topic) {
      failed = `a bracket that names a topic rather than a fact (${topic})`
      continue
    }
    // A number is allowed when it was measured, when the page publishes it, or when
    // the line being replaced already carries it. Nothing else.
    const allowed = [input.facts.join(' '), input.current, (input.sources ?? []).join(' ')].join(' ')
    if (digits(value).some((digit) => !allowed.includes(digit))) {
      failed = 'a number that was not measured'
      continue
    }
    // A price is only allowed when it was read beside the item it is attached to.
    const bindings = input.bindings ?? []
    const pairs = [...value.matchAll(/([A-Z][A-Za-z0-9' -]{2,40}?)\s*\(\s*(\d{2,4})\s*(?:EGP|LE)?\s*\)/g)]
    const misbound = pairs.filter((pair) => {
      const name = pair[1].trim().toLowerCase()
      const price = pair[2]
      return !bindings.some(
        (binding) => binding.price === price && (name.includes(binding.name.toLowerCase()) || binding.name.toLowerCase().includes(name)),
      )
    })
    if (misbound.length) {
      failed = `a price that is not the price of that item (${misbound[0][0].slice(0, 40)})`
      continue
    }
    return { value }
  }
  return { value: '', problem: `the English line broke a rule: ${failed}` }
}

/** The Arabic line, carrying the same claim and the same brackets. */
export async function passCopyArabic(
  complete: Complete,
  input: { english: string; facts: string[]; names?: string[] },
): Promise<{ value: string; problem?: string }> {
  let failed = 'empty answer'
  for (let attempt = 0; attempt < 3; attempt++) {
    const answer = await complete(
      [
        'اكتب نفس المعنى بالعربية الفصحى الواضحة، جملة قصيرة يفهمها قارئ في القاهرة والرياض ودبي.',
        `الجملة الإنجليزية: ${input.english}`,
        'حافظ على نفس الادعاء ونفس الدليل: لو الإنجليزي فيه دليل، العربي لازم فيه نفس الدليل.',
        'أي حاجة البراند لازم يوفرها تفضل بين قوسين زي ما هي: [المكوّن] / [مصدر اللحم].',
        'أسماء الأصناف زي ما هي مطبوعة على المنيو بالإنجليزي، بنفس الترتيب، ومن غير تغيير حرف واحد. الجملة حواليها هي اللي تبقى عربية.',
        'واللي بين القوسين يبقى عربي كمان: [عدد الأفراد]، [سنة التأسيس]، [المكوّن]، [المورّد]. ممنوع قوسين بالإنجليزي جوه جملة عربية.',
        /"[^"]+"/.test(input.english)
          ? 'والشعار اللي بين علامتي تنصيص بيفضل بالإنجليزي زي ما هو بالحرف جوه الجملة العربية.'
          : 'مفيش شعار في الجملة الإنجليزية، فمتضيفش شعار.',
        'ممنوع: أي رقم غير الموجود في الجملة الإنجليزية، وأي عامية، وأي فصحى متقلة زي "يجب أن" أو "من الجدير بالذكر".',
        attempt > 0 ? 'إجابتك السابقة لم تُقبل. اكتب تاني مع مراعاة القواعد.' : '',
        'اكتب الجملة بس.',
      ]
        .filter(Boolean)
        .join('\n'),
      220,
    )
    const value = clean(answer)
    if (!value) {
      failed = 'empty answer'
      continue
    }
    if (FORMAL.test(value)) {
      failed = 'officialese'
      continue
    }
    if (DIALECT.test(value)) {
      failed = 'dialect'
      continue
    }
    if (digits(value).some((digit) => !input.english.includes(digit))) {
      failed = 'a number the English does not carry'
      continue
    }
    // The Arabic may translate the words inside a bracket, but it may not drop one:
    // a proof the English asks the brand for must still be asked for in Arabic.
    // The brand's own line is an asset, not a sentence: it stays in English, in quotes,
    // in the Arabic report too. It is recognised however the English wrote it.
    const tagline = BRAND_LINE.test(input.english) ? 'Simple. Not Basic.' : ''
    // The two languages must offer the same menu: same item names, same order,
    // same prices. A client reading the Arabic cannot be sold a different plate.
    const names = input.names ?? []
    let cursor = 0
    let dropped = ''
    for (const name of names) {
      const at = value.indexOf(name, cursor)
      if (at === -1) {
        dropped = name
        break
      }
      cursor = at + name.length
    }
    if (dropped) {
      failed = `the Arabic drops or reorders the item "${dropped}"`
      continue
    }
    if (digits(value).join(',') !== digits(input.english).join(',')) {
      failed = 'the Arabic carries different numbers from the English'
      continue
    }
    const brandLines = [...(input.english.match(/"[^"]+"/g) ?? []), ...(tagline ? [tagline] : [])]
    if (brandLines.some((line) => !value.includes(line))) {
      failed = "the brand's own line was translated"
      continue
    }
    if (/\[[^\]]*[A-Za-z][^\]]*\]/.test(value)) {
      failed = 'a bracket left in English inside the Arabic'
      continue
    }
    if (brackets(value).length !== brackets(input.english).length) {
      failed = 'a bracketed fact was dropped or added'
      continue
    }
    return { value }
  }
  return { value: '', problem: `the Arabic line broke a rule: ${failed}` }
}

/** Every block, English then Arabic, with the brackets it still needs. */
export async function passCopy(
  complete: Complete,
  blocks: {
    block: string
    current: string
    finding: string
    facts: string[]
    requires?: string
    sources?: string[]
    bindings?: { name: string; price: string }[]
  }[],
  brand: string,
): Promise<CopyPassResult> {
  const out: CopyBlock[] = []
  const problems: string[] = []
  for (const block of blocks) {
    const english = await passCopyEnglish(complete, { ...block, brand })
    if (!english.value) {
      problems.push(`${block.block}: ${english.problem ?? 'no English line'}`)
      continue
    }
    // The item names the English actually used, in the order it used them.
    const usedNames = (block.bindings ?? [])
      .map((binding) => ({ name: binding.name, at: english.value.indexOf(binding.name) }))
      .filter((entry) => entry.at >= 0)
      .sort((a, b) => a.at - b.at)
      .map((entry) => entry.name)
    const arabic = await passCopyArabic(complete, {
      english: english.value,
      facts: block.facts,
      names: usedNames,
    })
    if (!arabic.value) {
      problems.push(`${block.block}: ${arabic.problem ?? 'no Arabic line'}`)
      continue
    }
    // A bracket the page itself answers is not an open item: the price is published,
    // so it stays in the copy as a price and never appears in the brand's to-do list.
    const published = [block.current, ...(block.sources ?? []), ...block.facts].join(' ')
    const open = brackets(english.value).filter((item) => {
      const inner = item.slice(1, -1).trim()
      if (!inner) return false
      // Word-bounded, so a bracket asking for an ingredient is not answered by the
      // word "ingredients" appearing somewhere on the page.
      const escaped = inner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return !new RegExp(`\\b${escaped}\\b`, 'i').test(published)
    })
    out.push({
      block: block.block,
      current: block.current,
      english: english.value,
      arabic: arabic.value,
      placeholders: open,
    })
  }
  return { blocks: out, problems }
}


/**
 * A line built around facts the model never touches.
 *
 * Item names and prices are injected from the page's own bindings, so no pass can
 * translate a proper noun, move a price to another dish, or invent either. The model
 * writes only the words between the slots, and the slots are filled back in here.
 */
export async function passCopyWithSlots(
  complete: Complete,
  input: { block: string; template: string; slots: string[]; facts: string[] },
): Promise<{ english: string; arabic: string; problem?: string }> {
  const english = input.template.replace(/\{(\d)\}/g, (_, index) => input.slots[Number(index) - 1] ?? '')
  for (let attempt = 0; attempt < 3; attempt++) {
    const answer = await complete(
      [
        'اكتب نفس الجملة بالعربية الفصحى الواضحة، جملة قصيرة.',
        `الجملة: ${input.template}`,
        'الأجزاء اللي بين {1} و{2} زي ما هي: متترجمهاش ومتغيرش ترتيبها ومتحطش حاجة مكانها.',
        'ممنوع: أي رقم مش موجود في الجملة، وأي عامية، وأي فصحى متقلة.',
        attempt > 0 ? 'إجابتك السابقة لم تُقبل. اكتب تاني وحافظ على {1} و{2} كما هما.' : '',
        'اكتب الجملة بس.',
      ]
        .filter(Boolean)
        .join('\n'),
      220,
    )
    const value = clean(answer)
    if (!value) continue
    if (FORMAL.test(value) || DIALECT.test(value)) continue
    let cursor = 0
    let ok = true
    for (const index of [...input.template.matchAll(/\{(\d)\}/g)].map((match) => match[1])) {
      const at = value.indexOf(`{${index}}`, cursor)
      if (at === -1) {
        ok = false
        break
      }
      cursor = at + index.length + 2
    }
    if (!ok) continue
    const arabic = value.replace(/\{(\d)\}/g, (_, index) => input.slots[Number(index) - 1] ?? '')
    if (digits(arabic).join(',') !== digits(english).join(',')) continue
    return { english, arabic }
  }
  return { english, arabic: '', problem: 'the Arabic line could not keep the facts intact' }
}

/** The items a block should name: the page's own order, filtered to what fits. */
export function leadItems(
  bindings: { name: string; price: string }[],
  options: { match?: RegExp; exclude?: RegExp; take: number },
): { name: string; price: string }[] {
  const seen = new Set<string>()
  return bindings
    .filter((binding) => (options.match ? options.match.test(binding.name) : true))
    .filter((binding) => (options.exclude ? !options.exclude.test(binding.name) : true))
    .filter((binding) => {
      if (seen.has(binding.name)) return false
      seen.add(binding.name)
      return true
    })
    .slice(0, options.take)
}
