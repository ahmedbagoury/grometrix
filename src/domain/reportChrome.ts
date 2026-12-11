/**
 * The report's own words, in both languages.
 *
 * Authored, not generated. A label table is read by every client the report is sent
 * to, and a machine that writes "فراءة" for "قراءة" is a machine that will write a
 * wrong number next. The vocabulary is fixed here so the same word appears on every
 * screen: a finding is always a نتيجة, a move is always a حركة.
 *
 * Counts are composed at render (see countLabel) because Arabic inflects the noun:
 * أربعة عشر قسمًا, ثلاثة أقسام, قسمان.
 */

export const AR_CHROME: Record<string, string> = {
  Grometrix: 'جروميتريكس',
  'Strategic brand audit': 'تدقيق استراتيجي للعلامة التجارية',
  Read: 'تاريخ القراءة',
  'Print / Save as PDF': 'طباعة / حفظ كملف PDF',
  'Client link not created': 'لم يُنشأ رابط العميل',
  'Copy report URL': 'انسخ رابط التقرير',
  Copied: 'تم النسخ',
  sections: 'قسمًا',
  'The report': 'التقرير',
  Tab: 'تبويب',
  moves: 'خطوات',
  findings: 'ملاحظات',
  'Diagnosis & brief': 'التشخيص والملخص',
  'Journey & problems': 'المسار والمشكلات',
  'Positioning & rivals': 'التمركز والمنافسون',
  'Content & language': 'المحتوى واللغة',
  'Roadmap & method': 'خارطة الطريق والمنهجية',
  Verdict: 'الحكم',
  'The decision': 'القرار',
  'Do this first': 'ابدأ بهذا',
  'What to do first': 'ما يُنفَّذ أولًا',
  'In the order to do them. Each one names the finding it answers, what it takes, and what is different once it is done.':
    'بالترتيب الذي تُنفَّذ به. كل خطوة تذكر الملاحظة التي تعالجها، وما تحتاجه، وما يتغير بعد إتمامها.',
  Answers: 'تعالج',
  Takes: 'تحتاج',
  'Done when': 'يُعدّ منتهيًا عندما',
  'Where it stands, in one page': 'الحالة في صفحة واحدة',
  'Executive diagnosis': 'التشخيص التنفيذي',
  'Who it serves': 'من تخدمهم العلامة',
  'Pages read': 'الصفحات المقروءة',
  'What each page says': 'محتوى كل صفحة',
  'Evidence discipline': 'ضوابط الأدلة',
  'The path a buyer takes': 'مسار المشتري',
  'The findings': 'الملاحظات',
  'The copy, written': 'النص الجاهز للنشر',
  'The line that runs today': 'السطر المعروض اليوم',
  'Runs today': 'المعروض اليوم',
  'The brand supplies': 'توفره العلامة',
  'What the pages claim': 'ما تدّعيه الصفحات',
  'The comparison set': 'مجموعة المقارنة',
  'Where the comparison stops': 'حدود المقارنة',
  'Language and copy': 'اللغة والنص',
  'Structure and access': 'البنية والوصول',
  'The plan, in three bands': 'الخطة في ثلاث مراحل',
  'What each fix needs': 'ما يحتاجه كل إصلاح',
  'What this pass could not verify': 'ما تعذّر التحقق منه في هذه القراءة',
  'What the brand has to supply': 'ما توفره العلامة',
  'What was reviewed': 'ما تمت مراجعته',
  'How it was judged': 'كيف تم الحكم',
  'What this is not': 'ما ليس هذا التقرير',
  'What happens': 'ما يحدث',
  'Why it costs': 'سبب التكلفة',
  Evidence: 'الدليل',
  Fix: 'الإصلاح',
  'Do this': 'نفّذ هذا',
  Page: 'الصفحة',
  Heading: 'العنوان',
  Description: 'الوصف',
  Present: 'موجود',
  Missing: 'غير موجود',
  'No heading published': 'لا يوجد عنوان منشور',
  'No page recorded': 'لا توجد صفحة مسجلة',
  'Every finding carries its evidence: a quote, a measured value or a render of the page. No scores, no estimates, no invented metrics.':
    'كل ملاحظة تحمل دليلها: اقتباس، أو قيمة مقيسة، أو صورة من الصفحة. لا درجات، ولا تقديرات، ولا أرقام مُختلقة.',
  'What the business is, what a buyer meets in the first ten minutes, and the findings that matter, each one tied to the page it came from.':
    'ما طبيعة النشاط، وما يواجهه المشتري في أول عشر دقائق، والملاحظات المهمة، كل واحدة مرتبطة بالصفحة التي جاءت منها.',
  'The pages in the order a buyer meets them, then every finding that carries its evidence.':
    'الصفحات بترتيب ما يواجهه المشتري، ثم كل ملاحظة تحمل دليلها.',
  'The rule from here': 'القاعدة من الآن فصاعدًا',
  'Home page hero and its calls to action': 'أعلى الصفحة الرئيسية وأزرار الطلب',
  'Menu intro and three named starter orders': 'مقدمة القائمة وثلاثة طلبات أولى بأسمائها',
  'Family and group section': 'قسم العائلة والمجموعات',
  'About page, written from the customer side': 'صفحة «من نحن»، مكتوبة من منظور العميل',
  'The freshness claim and its proof': 'ادعاء الطزاجة ودليله',
  'The line that runs today, and the line to publish instead. Facts the brand has to supply are in brackets, and the PDF prints the language on screen.':
    'السطر المعروض اليوم، والسطر الذي يُنشر بدلًا منه. وما توفره العلامة بين قوسين. وملف PDF يُطبع باللغة المعروضة على الشاشة.',
  English: 'English',
  'العربية': 'العربية',
}

/** The section names, as the library defines them, in Arabic. */
export const AR_SECTIONS: Record<string, string> = {
  Identity: 'الهوية',
  Offer: 'العرض',
  Journey: 'المسار',
  Proof: 'الإثبات',
  Language: 'اللغة',
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const toArabicDigits = (value: string) => value.replace(/[0-9]/g, (digit) => AR_DIGITS[Number(digit)])

/**
 * A count in Arabic: the digits are Arabic-Indic and the noun is inflected, because
 * "14 أقسام" is as wrong as a wrong price. Prices and quotes keep Western digits:
 * they are the page's own numbers, not the report's.
 */
export function countLabel(count: number, kind: 'sections' | 'moves' | 'findings' | 'blocks', lang: 'en' | 'ar'): string {
  if (lang === 'en') return `${count} ${kind}`
  const forms: Record<typeof kind, [string, string, string, string]> = {
    sections: ['قسم', 'قسمان', 'أقسام', 'قسمًا'],
    moves: ['خطوة', 'خطوتان', 'خطوات', 'خطوةً'],
    findings: ['ملاحظة', 'ملاحظتان', 'ملاحظات', 'ملاحظةً'],
    blocks: ['نص', 'نصان', 'نصوص', 'نصًا'],
  }
  const [one, two, few, many] = forms[kind]
  const digits = toArabicDigits(String(count))
  const noun = count === 1 ? one : count === 2 ? two : count >= 3 && count <= 10 ? few : many
  return `${digits} ${noun}`
}
