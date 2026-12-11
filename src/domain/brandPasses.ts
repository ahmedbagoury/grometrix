/**
 * The writer, in narrow passes.
 *
 * One call producing a whole card does five jobs badly: fixing one field breaks
 * the one beside it. Each pass below does exactly one job, and its answer is
 * checked before the next pass runs. A pass that cannot answer cleanly stops the
 * card, and the card goes to the unverified list instead of printing something
 * weak.
 */

import type { BrandMaterial } from './brandMaterial'
import type { CandidateArgument } from './argumentLibrary'

export type Complete = (prompt: string, maxTokens?: number) => Promise<string>

export interface PassContext {
  material: BrandMaterial
  argument: CandidateArgument
  facts: string[]
  quotes: { text: string; page: string }[]
  /** What earlier passes produced. */
  observation?: string
  tension?: string
  customer?: string
  business?: string
  fix?: string
}

const BANNED = 'funnel, conversion, CTA, UX, UI, SEO, engagement, optimise, bounce, cart'

const evidence = (context: PassContext) =>
  [
    `THE PAGES READ: ${context.material.pages.map((page) => `${page.page} (${page.url})`).join(', ')}`,
    `WHAT THE PASS MEASURED:`,
    ...context.facts.map((fact) => `- ${fact}`),
    context.quotes.length
      ? `LINES THE BRAND PUBLISHES (quote only these, exactly):\n${context.quotes
          .slice(0, 8)
          .map((line) => `- "${line.text}" (page: ${line.page})`)
          .join('\n')}`
      : 'NO LINE EXISTS FOR THIS ARGUMENT: it is argued from the measurement alone.',
  ].join('\n')

/** One sentence, no lists, no hedging, no numbers that were not measured. */
const oneSentence = (text: string) => text.replace(/\s+/g, ' ').trim()

export interface PassResult {
  value: string
  problem?: string
}

/** Pass 1: what is on the page, as a fact. */
export async function passObservation(complete: Complete, context: PassContext): Promise<PassResult> {
  const answer = await complete(
    [
      'You state one fact about a website, in plain words a shopkeeper would use.',
      evidence(context),
      'Write ONE sentence stating what is on the page or missing from it, using only the measurement and lines above.',
      'No opinion, no cost, no fix, no numbers that are not in the measurement. Answer with the sentence only.',
    ].join('\n\n'),
    120,
  )
  const value = oneSentence(answer)
  if (value.split(/\s+/).length > 40) return { value, problem: 'the observation runs long' }
  return { value }
}

/** Pass 2: the strategic idea underneath the fact. */
export async function passTension(complete: Complete, context: PassContext): Promise<PassResult> {
  const answer = await complete(
    [
      'You name the strategic idea underneath one observation about a brand.',
      `THE OBSERVATION: ${context.observation}`,
      `THE IDEA THIS ARGUMENT STANDS FOR: ${context.argument.tension}`,
      'Write ONE sentence: the general truth this site is an example of. It must be different from the observation and from the idea above, and it must not name the brand.',
      'Answer with the sentence only.',
    ].join('\n\n'),
    120,
  )
  const value = oneSentence(answer)
  if (PROMISE.test(value)) return { value, problem: 'the tension promises an outcome' }
  if (new RegExp(`\\b(${BANNED.split(', ').join('|')})\\b`, 'i').test(value)) {
    return { value, problem: 'the tension uses a word the report bans' }
  }
  return { value }
}

/** Pass 3: what the customer does instead, on that page. */
export async function passCustomer(complete: Complete, context: PassContext): Promise<PassResult> {
  const answer = await complete(
    [
      'You write the customer half of a finding: what a real customer does, or cannot do, when they meet this page.',
      `THE OBSERVATION: ${context.observation}`,
      `THE PAGES: ${context.material.pages.map((page) => page.url).join(', ')}`,
      'Write ONE sentence about the CUSTOMER only: what they do instead, or what they cannot find. Name the moment on the page.',
      'Do not mention the business, money, orders lost, trust or loyalty. No numbers. Answer with the sentence only.',
    ].join('\n\n'),
    120,
  )
  const value = oneSentence(answer)
  if (/\b(business|revenue|sales|orders|trust|loyalty|profit)\b/i.test(value)) {
    return { value, problem: 'the customer line talks about the business' }
  }
  return { value }
}

/** Pass 4: what that costs the business. */
export async function passBusiness(complete: Complete, context: PassContext): Promise<PassResult> {
  let last: PassResult = { value: '' }
  for (let attempt = 0; attempt < 3; attempt++) {
    const answer = await complete(
      [
        'You write the business half of a finding: what the customer behaviour described below costs this business.',
        `THE OBSERVATION: ${context.observation}`,
        `WHAT THE CUSTOMER DOES: ${context.customer}`,
        'Write ONE sentence about the BUSINESS only: the thing it loses because of that behaviour. It must follow from the customer sentence and stay specific to this brand.',
        'Do not describe the customer. Do not write what the brand believes or intends. No numbers. Answer with the sentence only.',
        attempt > 0
          ? 'Your last answer described the customer again. Name the thing the business loses: an order it does not take, a table it does not fill, a choice it does not get to make.'
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      120,
    )
    const value = oneSentence(answer)
    if (/\b(cost|lose|loses|lost|miss|missing|give|gives|hand|pay|spend|leave|leaves|order|table|visit)\b/i.test(value)) {
      return { value }
    }
    last = { value, problem: 'the business line names no business consequence' }
  }
  return last
}

/** Pass 5: the fix, in the brand's terms. */
export async function passFix(complete: Complete, context: PassContext): Promise<PassResult> {
  let last: PassResult = { value: '' }
  for (let attempt = 0; attempt < 3; attempt++) {
    const answer = await complete(
      [
        'You write the fix for one brand finding, in the brand\'s own terms: what to author or decide.',
        `THE OBSERVATION: ${context.observation}`,
        `THE SHAPE OF THE FIX: ${context.argument.fixShape}`,
        'Write ONE sentence starting with a verb, naming the thing to author or decide. No tags, no tools, no software.',
        'Never state how many people make up a group, and never how long the work takes.',
        `Banned words: ${BANNED}. Answer with the sentence only.`,
        attempt > 0 ? 'Your last answer broke one of those rules. Answer again, and leave out the number or the length of time.' : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      120,
    )
    const value = oneSentence(answer)
    const problem = /\b(tag|alt text|meta|schema|html|css|plugin|tool)\b/i.test(value)
      ? 'the fix names a technical change instead of a brand one'
      : PEOPLE_NUMBER.test(value)
        ? 'the fix invents a group size'
        : DURATION.test(value)
          ? 'the fix estimates how long the work takes'
          : ''
    if (!problem) return { value }
    last = { value, problem }
  }
  return last
}

/** The quote a card shows: it must come from the page the finding is about. */
export function chooseQuote(context: PassContext, page?: string): { text: string; page: string } | null {
  const wanted = page ?? context.argument.accepts.pages?.[0]
  const scoped = wanted ? context.quotes.filter((line) => line.page === wanted) : context.quotes
  return scoped[0] ?? null
}

/** A move a client can start, as the report's recommendations section carries it. */
export interface Move {
  do: string
  answers: string
  effort: string
  after: string
}

export interface MovePassResult {
  moves: Move[]
  problems: string[]
}

/** The words that turn a fix into a promise the report cannot keep. */
const PROMISE = /\b(\d+\s?%|percent|increase|boost|grow|double|triple|revenue|conversion rate|ROI)\b/i

/** A group size nobody counted. "A table" or "a group" needs no number. */
const PEOPLE_NUMBER =
  /\b(\d+|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(person|people|diners|guests|friends|family|adults|kids)\b/i

/** How long the work takes: an estimate the report cannot stand behind. */
const DURATION =
  /\b(\d+|a|an|one|two|three|half a)[\s-]*(day|days|week|weeks|month|months|hour|hours|minute|minutes)\b/i

/**
 * Pass: the moves, in the order to do them.
 *
 * The order is the argument, so the first move is the decision the whole audit
 * turns on. Each move names the finding it answers, what it takes in plain terms,
 * and the state that is different once it is done - never a promised number.
 */
export async function passMoves(
  complete: Complete,
  findings: { title: string; observation: string; fix: string; tension: string }[],
): Promise<MovePassResult> {
  const answer = await complete(
    [
      'You turn the findings of a brand audit into the moves the client should make, in order.',
      'THE FINDINGS:',
      ...findings.map((finding, index) => `${index + 1}. ${finding.title} - ${finding.observation} Fix: ${finding.fix}`),
      'Write at most five moves, most important first. The first move is the decision the whole audit turns on.',
      'Answer as JSON only: {"moves":[{"do":string,"answers":string,"effort":string,"after":string}]}',
      'do: an action the brand can start, beginning with a verb.',
      'answers: the title of the finding it answers, copied exactly from the list above.',
      'effort: what the work is and who does it - "a copy rewrite with an Arabic writer", "a menu template change", "one workshop with the chef". Never how long it takes, never a number of people, never a percentage.',
      'after: the state that is different once it is done, which someone could check by looking. No promised numbers.',
    ].join('\n'),
    900,
  )
  const problems: string[] = []
  let parsed: { moves?: Move[] } = {}
  try {
    parsed = JSON.parse(answer.replace(/^```(?:json)?|```$/g, '').trim())
  } catch {
    return { moves: [], problems: ['the moves pass did not answer with JSON'] }
  }
  const norm = (text: string) => String(text ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[.]+$/, '').trim()
  const moves = (parsed.moves ?? []).slice(0, 5).filter((move) => {
    const text = `${move.do} ${move.effort} ${move.after}`
    if (PROMISE.test(text)) {
      problems.push(`"${String(move.do).slice(0, 40)}" promises an outcome`)
      return false
    }
    if (PEOPLE_NUMBER.test(text)) {
      problems.push(`"${String(move.do).slice(0, 40)}" invents a group size nobody counted`)
      return false
    }
    if (DURATION.test(`${move.do} ${move.effort}`)) {
      problems.push(`"${String(move.do).slice(0, 40)}" estimates how long it takes`)
      return false
    }
    // The model paraphrases a title far more often than it copies one, so a move
    // points at the finding it shares most of its words with, and the card prints
    // that finding's own title.
    const titleWords = (text: string) =>
      new Set(norm(text).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((word) => word.length > 3))
    const overlap = (finding: { title: string }) => {
      const wanted = titleWords(finding.title)
      const given = titleWords(move.answers)
      const shared = [...wanted].filter((word) => given.has(word)).length
      return shared / Math.max(1, wanted.size)
    }
    const scored = findings.map((finding) => ({ finding, score: overlap(finding) })).sort((a, b) => b.score - a.score)
    const answered = scored[0] && scored[0].score >= 0.5 ? scored[0].finding : undefined
    if (!answered) {
      problems.push(`"${String(move.do).slice(0, 40)}" answers no finding by its title`)
      return false
    }
    // Print the finding's own title, so the move points at the card by its exact words.
    move.answers = answered.title
    return Boolean(move.do && move.effort && move.after)
  })
  return { moves, problems }
}

/**
 * The verdict pass: the one sentence the whole audit reaches, and the decision the
 * rest waits on. It is written last, from what the other passes already produced,
 * so it can say something none of them said on their own.
 */
export async function passVerdict(
  complete: Complete,
  input: { findings: { title: string; observation: string }[]; sections: { name: string; verdict: string }[]; firstMove: string },
): Promise<{ verdict?: { headline: string; body: string }; problem?: string }> {
  const answer = await complete(
    [
      'You write the verdict of a brand audit: the one sentence the whole pass reaches.',
      'THE FINDINGS, by title:',
      ...input.findings.map((finding) => `- ${finding.title}: ${finding.observation}`),
      'THE SECTIONS, as each one was summed up:',
      ...input.sections.map((section) => `- ${section.name}: ${section.verdict}`),
      `THE FIRST MOVE, the decision the rest waits on: ${input.firstMove}`,
      'Answer as JSON only: {"headline":string,"body":string}',
      'headline: one sentence, at most 22 words, saying what ALL the sections share: the one habit of this brand that produces every finding above. Not the strongest single finding, and not a restatement of any section line. Name one thing, not three: no comma-joined list of faults, and no "and" joining two verdicts. It must not be any title above and must not name a section.',
      'body: one full sentence naming the choice the brand has to make, starting "Whether to" and ending with a full stop. It is a decision, not a task: do not copy the wording of the first move. No numbers, no promises.',
      'Write about the brand, never as it: no "we", "our" or "us".',
      'Name only what the findings above name. Do not add design, visuals, marketing or channels they did not mention.',
    ].join('\n'),
    400,
  )
  let parsed: { headline?: string; body?: string } = {}
  try {
    parsed = JSON.parse(answer.replace(/^```(?:json)?|```$/g, '').trim())
  } catch {
    return { problem: 'the verdict pass did not answer with JSON' }
  }
  const headline = String(parsed.headline ?? '').replace(/\s+/g, ' ').trim()
  const body = String(parsed.body ?? '').replace(/\s+/g, ' ').trim()
  if (!headline || !body) return { problem: 'the verdict pass left a line empty' }
  if (body.toLowerCase().includes(input.firstMove.toLowerCase().slice(0, 30).toLowerCase())) {
    return { problem: 'the verdict body copies the first move' }
  }
  if (headline.split(' ').length > 26) return { problem: 'the verdict runs long' }
  if ((headline.match(/,/g) ?? []).length >= 2) return { problem: 'the verdict is a list' }
  if (/\bnot\b.*\bbut\b|\brather than\b/i.test(headline)) return { problem: 'the verdict argues with itself' }
  if (input.findings.some((finding) => finding.title.trim().toLowerCase() === headline.replace(/\.$/, '').toLowerCase())) {
    return { problem: 'the verdict repeats a finding title' }
  }
  if (/\d/.test(headline) || PROMISE.test(headline)) return { problem: 'the verdict carries a number or a promise' }
  const words = (text: string) =>
    new Set(text.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((word) => word.length > 4))
  const verdictWords = words(headline)
  for (const section of input.sections) {
    const sectionWords = words(section.verdict)
    const shared = [...verdictWords].filter((word) => sectionWords.has(word)).length
    if (shared / Math.max(1, verdictWords.size) > 0.45) return { problem: `the verdict restates the ${section.name} section` }
  }
  return { verdict: { headline, body } }
}
