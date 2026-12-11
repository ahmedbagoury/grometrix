/**
 * The Arabic edition of the report.
 *
 * It is written from the English fields that already passed their checks, one
 * field per call, in clear Modern Standard Arabic: simple sentences that read the
 * same in Cairo, Riyadh and Dubai. Not Egyptian dialect, which most Arabic readers
 * outside Egypt do not follow, and not the register of a government letter either.
 * The test for every line is whether a brand would publish it unchanged in both
 * Cairo and Riyadh.
 *
 * The rules are the same rules: no number the measurement did not count, no
 * promised outcome, no softening, and a fix that reads as an instruction.
 */

export type Complete = (prompt: string, maxTokens?: number) => Promise<string>

export interface ArabicField {
  value: string
  problem?: string
}

const PROMISE = /\b(نسبة|في المئة|زيادة المبيعات|مضاعفة|أرباح|معدل التحويل)\b/
const FORMAL =
  /(يجب أن|ينبغي|يتعين|تجدر الإشارة|من الجدير بالذكر|بالإضافة إلى ذلك|حيث أن|ومن ثم|عليه فإن|بناءً على ذلك|في ضوء ما سبق)/

/** Dialect that would lose a reader in Riyadh or Dubai. */
const DIALECT =
  /(^|\s)(مش|مفيش|بتاع|بتاعة|بتوع|عشان|كده|كدا|اللي|ده|دي|دول|إحنا|احنا|حاجة|خالص|يبقى|برضه|لسه|كمان|زي|بص|يا عم|محتاجين|عايزين|هيحس|هيفتح|هيكون|هيعمل|هنعمل|هيخلي)(\s|$)/
/** Politeness that drains the finding. A report nobody can feel is a report nobody acts on. */
const SOFTENED = /(قد يكون|قد تكون|ربما|من الممكن|إلى حد ما|بعض الشيء|نوعاً ما|يبدو أن)/

const digitsIn = (text: string) => (text.match(/[0-9٠-٩]+/g) ?? [])

/** Numbers written as words, so a count cannot slip past the digit check. */
const NUMBER_WORDS = ['اتنين', 'تلاتة', 'تلاتين', 'أربعة', 'أربعين', 'خمسة', 'خمسين', 'ستة', 'ستين', 'سبعة', 'سبعين', 'تمانية', 'تمانين', 'تسعة', 'تسعين', 'عشرة', 'عشرين', 'مية', 'ميتين', 'ألف']

/**
 * A number is allowed only when the English field being carried already states it.
 * The Arabic carries the same counts and adds none of its own, not even a measured
 * one the English sentence chose to leave out.
 */
const inventedNumbers = (text: string, allowed: string[]) => {
  const permitted = allowed.join(' ')
  return digitsIn(text).filter((digit) => !permitted.includes(digit))
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * One field, written in Egyptian Arabic from its English original. The English is
 * given as the meaning to carry, never as words to translate.
 */
/** The verbs a fix can open with. A fix is an instruction, not a second observation. */
const FIX_VERBS = [
  'اكتب', 'اكتبي', 'أنشئ', 'انشئ', 'اعمل', 'أعد', 'اعد', 'غيّر', 'غير', 'ضيف', 'أضف', 'اضف',
  'سمّي', 'سمي', 'اذكر', 'حدد', 'احذف', 'ابدأ', 'انقل', 'رتّب', 'اعرض', 'اختار', 'قسّم', 'اجمع',
  'اضبط', 'صحح', 'حسّن', 'حسن', 'وحّد', 'وحد', 'أطلق', 'اطلق', 'استبدل', 'أزل', 'ازل',
]

const words = (text: string) =>
  new Set(text.replace(/[^\u0600-\u06FF\s]/g, ' ').split(/\s+/).filter((word) => word.length > 3))

/** How much of one line is already in the other. */
const overlap = (a: string, b: string) => {
  const first = words(a)
  const second = words(b)
  if (!first.size) return 0
  return [...first].filter((word) => second.has(word)).length / first.size
}

export async function passArabicField(
  complete: Complete,
  input: { what: string; english: string; facts: string[]; mustInstruct?: boolean; notThis?: string },
): Promise<ArabicField> {
  const prompt = [
    'أنت كاتب تقرير لصاحب براند في مصر. التقرير بالإنجليزي، وانت بتكتب النسخة اللي العميل المصري هيقراها.',
    `الخانة المطلوبة: ${input.what}`,
    `المعنى بالإنجليزي: ${input.english}`,
    `الأرقام اللي اتعدت على الموقع: ${input.facts.join(' | ')}`,
    'اكتب جملة واحدة بعربية فصحى واضحة وبسيطة، بنفس المعنى. متترجمش كلمة بكلمة، وقول المعنى كامل في جملة واحدة.',
    'المطلوب لغة يفهمها قارئ في القاهرة والرياض ودبي زي بعض: جملة قصيرة، كلمات عادية، من غير عامية مصرية أو خليجية، ومن غير تقل فصحى زي "يجب أن" أو "تجدر الإشارة" أو "من الجدير بالذكر".',
    'ممنوع: أي رقم غير المذكور فوق، وأي وعد بالنتيجة (نسبة، زيادة مبيعات، تحويل).',
    'وممنوع تلطيف الملاحظة: لا "قد يكون" ولا "ربما" ولا "من الممكن" ولا "إلى حد ما". قول المشكلة محددة وعلى المكشوف.',
    input.mustInstruct
      ? 'دي خانة التصليح: ابدأ الجملة بفعل أمر (اكتب، غيّر، ضيف، سمّي، انقل). ممنوع توصف المشكلة تاني، وممنوع تعيد صياغة الملاحظة.'
      : '',
    'اكتب الجملة بس، من غير مقدمات.',
  ]
    .filter(Boolean)
    .join('\n')
  let failed = 'empty answer'
  for (let attempt = 0; attempt < 3; attempt++) {
    const shortPrompt = [
      'اكتب جملة واحدة بعربية فصحى واضحة بنفس معنى الجملة الإنجليزية دي:',
      input.english,
      'من غير أي رقم غير الموجود في الجملة، ومن غير عامية، ومن غير تقل فصحى.',
      input.mustInstruct ? 'وابدأ الجملة بفعل أمر.' : '',
    ]
      .filter(Boolean)
      .join('\n')
    const retryPrompt = `${prompt}\nملاحظة: إجابتك السابقة لم تُقبل. اكتب الجملة مرة أخرى مع مراعاة القواعد.`
    const answer = await complete(attempt === 0 ? prompt : failed === 'empty answer' ? shortPrompt : retryPrompt, 220)
    const value = clean(answer)
    if (!value) continue
    if (inventedNumbers(value, [input.english]).length) continue
    const carried = `${input.facts.join(' ')} ${input.english}`
    if (NUMBER_WORDS.some((word) => value.includes(word) && !carried.includes(word))) continue
    if (PROMISE.test(value)) continue
    if (FORMAL.test(value)) continue
    if (DIALECT.test(value)) continue
    if (SOFTENED.test(value)) continue
    if (input.mustInstruct && !FIX_VERBS.some((verb) => value.startsWith(verb))) continue
    if (input.notThis && overlap(value, input.notThis) > 0.5) continue
    return { value }
  }
  return { value: '', problem: `the Arabic line could not be written inside the rules: ${failed}` }
}

/** The whole card, field by field, in the order the report prints it. */
export async function passArabicCard(
  complete: Complete,
  card: { observation: string; customer: string; business: string; fix: string; facts: string[] },
): Promise<Record<string, ArabicField>> {
  const out: Record<string, ArabicField> = {}
  out.observation = await passArabicField(complete, { what: 'اللي بيحصل على الصفحة (ملاحظة)', english: card.observation, facts: card.facts })
  out.customer = await passArabicField(complete, { what: 'تكلفة على العميل', english: card.customer, facts: card.facts })
  out.business = await passArabicField(complete, { what: 'تكلفة على البراند', english: card.business, facts: card.facts })
  out.fix = await passArabicField(complete, {
    what: 'التصليح',
    english: card.fix,
    facts: card.facts,
    mustInstruct: true,
    notThis: out.observation.value,
  })
  return out
}

/** A move, in the same four parts the English section prints. */
export async function passArabicMove(
  complete: Complete,
  move: { do: string; answers: string; effort: string; after: string },
): Promise<Record<string, ArabicField>> {
  const facts: string[] = []
  return {
    do: await passArabicField(complete, { what: 'الحركة (فعل يبدأ بفعل)', english: move.do, facts }),
    effort: await passArabicField(complete, { what: 'محتاجة إيه ومن هيعمله (من غير مدة زمنية)', english: move.effort, facts }),
    after: await passArabicField(complete, { what: 'الحالة اللي بتتغير لما تخلص', english: move.after, facts }),
  }
}
