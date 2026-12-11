import { describe, expect, it } from 'vitest'
import type { ScanReport } from '@/domain/scan'
import { readActions, readBuyerPoint, readGap, splitLimits, summarise } from '@/features/scan/reportModel'

const gap = {
  gap:
    'Problem: Homepage has no H1 and uses a generic manufacturer description, while the About page positions Tova as artisan, handcrafted and exclusive since 2020. Impact: The handcrafted differentiation is not carried into the first buyer impression, pushing comparison on price and range alone. Priority: high',
  closes:
    'Solution: Make the artisan handcrafted clay and fiberglass positioning the homepage headline and hierarchy. Service: Brand Strategy & Positioning',
  sourceUrl: 'https://tovadesigns.com/',
  quote: 'Indoor and Outdoor Pots and Planters Manufacturers',
}

function report(overrides: Partial<ScanReport> = {}): ScanReport {
  return {
    url: 'https://tovadesigns.com',
    finalUrl: 'https://tovadesigns.com',
    fetchedAt: '2026-12-10T10:00:00.000Z',
    business: { name: 'Tova Designs', whatItIs: 'A pot maker.', audience: 'Terraces.' },
    buyerView: [],
    gaps: [],
    actions: [],
    checks: [],
    pages: [],
    model: { used: true, name: 'muse', note: 'answered' },
    ...overrides,
  }
}

describe('readGap', () => {
  it('splits the sentences the scanner wrote into the parts the page shows', () => {
    const finding = readGap(gap, 0)
    expect(finding.observed).toMatch(/^Homepage has no H1/)
    expect(finding.observed).not.toMatch(/Priority|Impact/)
    expect(finding.impact).toMatch(/^The handcrafted differentiation/)
    expect(finding.impact).not.toMatch(/Priority/)
    expect(finding.closes).toMatch(/^Make the artisan handcrafted/)
    expect(finding.closes).not.toMatch(/Service/)
    expect(finding.service).toBe('Brand Strategy & Positioning')
    expect(finding.priority).toBe('high')
    expect(finding.status).toBe('needs-improvement')
    expect(finding.limit).toBe(false)
  })

  it('keeps a title short without inventing words', () => {
    const finding = readGap(gap, 0)
    expect(finding.title.length).toBeLessThanOrEqual(97)
    expect(finding.observed.startsWith(finding.title.replace(/…$/, '').slice(0, 30))).toBe(true)
  })

  it('marks a critical priority as a critical status', () => {
    const finding = readGap({ ...gap, gap: 'Problem: No terms page exists. Impact: Buyers cannot confirm delivery. Priority: critical' }, 0)
    expect(finding.priority).toBe('critical')
    expect(finding.status).toBe('critical')
  })

  it('flags an item that is a limit of the reading, not a fact about the business', () => {
    const finding = readGap(
      {
        gap:
          'Problem: Competitor research with verified logos and links is not captured in this version of the scanner, so competitive position cannot be verified from this scan. Impact: Differentiation choices made now would rely on assumption rather than market evidence. Priority: medium',
        closes: 'Solution: Run a verified competitor audit before finalising positioning. Service: Business Strategy',
        sourceUrl: 'https://tovadesigns.com/',
        quote: 'Tova Designs - Pots & Planters',
      },
      0,
    )
    expect(finding.limit).toBe(true)
  })
})

describe('readBuyerPoint', () => {
  it('reads the impact and priority from a walk point', () => {
    const point = readBuyerPoint(
      {
        text:
          'Homepage has no H1, so a buyer gets no clear headline stating what Tova Designs sells on arrival. Impact: Slower comprehension and weaker search relevance, raising bounce risk. Priority: high',
        sourceUrl: 'https://tovadesigns.com/',
        quote: 'Tova Designs - Pots & Planters',
      },
      0,
    )
    expect(point.observed).toMatch(/^Homepage has no H1/)
    expect(point.impact).toMatch(/^Slower comprehension/)
    expect(point.status).toBe('needs-improvement')
  })

  it('keeps a medium point as an opportunity rather than a failure', () => {
    const point = readBuyerPoint(
      { text: 'Prices are shown in EGP. Impact: Buyers can gauge price. Priority: medium', sourceUrl: null, quote: '' },
      0,
    )
    expect(point.status).toBe('opportunity')
  })
})

describe('readActions', () => {
  it('reads the band off the step and drops it from the sentence', () => {
    const actions = readActions(
      report({
        actions: [
          { order: 1, text: 'NOW: Add a clear H1 homepage headline (Service: UX/UI Design)', sourceUrl: null },
          { order: 2, text: 'LATER: Build distinct landing paths', sourceUrl: null },
        ],
      }),
    )
    expect(actions[0].band).toBe('NOW')
    expect(actions[0].text).toMatch(/^Add a clear H1/)
    expect(actions[0].status).toBe('critical')
    expect(actions[1].band).toBe('LATER')
    expect(actions[1].status).toBe('opportunity')
  })
})

describe('summarise', () => {
  it('counts what the report says and leaves limits out of the counts', () => {
    const summary = summarise(
      report({
        gaps: [
          gap,
          {
            gap: 'Problem: No terms page. Impact: Buyers hesitate. Priority: critical',
            closes: 'Solution: Publish terms.',
            sourceUrl: null,
            quote: 'There are no terms on this site.',
          },
          {
            gap:
              'Problem: Competitor research is not captured in this version of the scanner. Impact: Positioning rests on assumption. Priority: medium',
            closes: 'Solution: Run a competitor audit.',
            sourceUrl: null,
            quote: '',
          },
        ],
        actions: [
          { order: 1, text: 'NOW: Do the first thing', sourceUrl: null },
          { order: 2, text: 'NOW: Do the second thing', sourceUrl: null },
          { order: 3, text: 'NEXT: Later thing', sourceUrl: null },
        ],
        checks: [
          { id: 'a', label: 'Site answers', state: 'pass', detail: '', evidenceUrl: null, closes: '' },
          { id: 'b', label: 'H1', state: 'fail', detail: '', evidenceUrl: null, closes: '' },
          { id: 'c', label: 'Prices', state: 'unknown', detail: '', evidenceUrl: null, closes: '' },
        ],
      }),
    )
    expect(summary.critical).toBe(1)
    // The two gaps, plus the failing 'H1' check, which is a finding in its own
    // right even though no gap talks about it.
    expect(summary.improvements).toBe(2)
    expect(summary.positive).toBe(1)
    expect(summary.unknownChecks).toBe(1)
    expect(summary.top).toHaveLength(2)
  })
})

describe('splitLimits', () => {
  it('separates the limits of the reading from the findings', () => {
    const { findings, limits } = splitLimits(
      report({
        gaps: [
          gap,
          {
            gap:
              'Problem: Competitor research is not captured in this version of the scanner. Impact: Positioning rests on assumption. Priority: medium',
            closes: 'Solution: Run a competitor audit.',
            sourceUrl: null,
            quote: '',
          },
        ],
      }),
    )
    expect(findings).toHaveLength(1)
    expect(limits).toHaveLength(1)
  })
})
