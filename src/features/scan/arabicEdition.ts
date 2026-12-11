import type { ScanReport } from '@/domain/scan'

/**
 * The report as an Arabic reader sees it.
 *
 * Every word the writer produced is replaced from the stored Arabic edition, and
 * every label is looked up in the stored chrome table. Nothing is translated here:
 * a line with no Arabic keeps its English rather than being machine-translated on
 * the fly, which is how a client ends up reading two different documents.
 */
export function applyArabic(report: ScanReport): ScanReport {
  const ar = report.ar
  if (!ar) return report
  // A move points at a card by its title, so an Arabic move must point at the Arabic title.
  const titleInArabic = (title: string) => {
    const index = report.gaps.findIndex((gap) => (gap.title ?? '').trim() === title.trim())
    return index >= 0 ? report.gaps[index].titleAr || title : title
  }
  return {
    ...report,
    verdict: report.verdict
      ? {
          headline: ar.verdict?.headline || report.verdict.headline,
          body: ar.verdict?.body || report.verdict.body,
        }
      : report.verdict,
    gaps: report.gaps.map((gap, index) => {
      const translated = ar.gaps?.[index]
      if (!translated) return gap
      return {
        ...gap,
        title: gap.titleAr || gap.title,
        sentence: gap.sentenceAr || gap.sentence,
        section: ar.sectionNames?.[gap.section ?? ''] ?? gap.section,
        gap: translated.observation || gap.gap,
        customer: translated.customer || gap.customer,
        business: translated.business || gap.business,
        closes: translated.fix || gap.closes,
        sectionVerdict: ar.sections?.find((section) => section.name === gap.section)?.verdict || gap.sectionVerdict,
        governance: ar.sections?.find((section) => section.name === gap.section)?.governance || gap.governance,
      }
    }),
    moves: report.moves?.map((move, index) => {
      const translated = ar.moves?.[index]
      if (!translated) return move
      return {
        ...move,
        do: translated.do || move.do,
        answers: titleInArabic(move.answers),
        effort: translated.effort || move.effort,
        after: translated.after || move.after,
      }
    }),
  }
}

/** The report's own words, in the language on screen. */
export function chromeFor(report: ScanReport, lang: 'en' | 'ar') {
  const map = report.ar?.chrome ?? {}
  return (text: string) => (lang === 'ar' ? map[text] ?? text : text)
}
