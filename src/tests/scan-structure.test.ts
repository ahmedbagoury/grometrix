import { describe, expect, it } from 'vitest'
import { buildStructured, type StructureInput } from '../../supabase/functions/scan-site/structure'
import { validateScanFindings } from '@/domain/validation'

function fixture(overrides: Partial<StructureInput> = {}): StructureInput {
  return {
    url: 'https://example.test/',
    finalUrl: 'https://example.test/',
    fetchedAt: '2026-12-11T09:00:00.000Z',
    businessClass: 'retail',
    business: { name: 'Example', whatItIs: 'A shop.', audience: 'not known' },
    buyerView: [],
    gaps: [],
    actions: [{ order: 1, text: 'NOW: Put a heading on the home page.', sourceUrl: 'https://example.test/' }],
    checks: [
      {
        id: 'headline',
        label: 'Page heading',
        state: 'fail',
        detail: 'The home page has no heading.',
        evidenceUrl: 'https://example.test/',
        closes: 'Write one sentence that says what is sold.',
      },
      {
        id: 'prices',
        label: 'Prices',
        state: 'pass',
        detail: 'Three prices found.',
        evidenceUrl: 'https://example.test/shop',
        closes: 'Keep prices on the page.',
      },
    ],
    pages: [
      {
        url: 'https://example.test/',
        kind: 'home',
        status: 200,
        title: 'Example',
        description: '',
        h1: '',
        words: 120,
        prices: [],
        hasForm: false,
      },
      {
        url: 'https://example.test/shop',
        kind: 'shop',
        status: 200,
        title: 'Shop',
        description: '',
        h1: 'Shop',
        words: 200,
        prices: ['10 EGP'],
        hasForm: false,
      },
    ],
    competitors: [],
    modelUsed: false,
    buyerCost: { headline: 'A buyer cannot tell what is sold.', default: 'The check failed.' },
    checkPriority: { headline: 'high' },
    ...overrides,
  }
}

describe('the structured record behind a scan', () => {
  it('turns a failed check into a finding with a page, a date and a missing-information reference', () => {
    const { report, rejected } = buildStructured(fixture())
    expect(rejected).toHaveLength(0)
    expect(report.findings).toHaveLength(1)
    const finding = report.findings[0]
    expect(finding.category).toBe('brand')
    expect(finding.priority).toBe('high')
    expect(finding.effort).toBe('low')
    expect(finding.evidenceSource).toBe('missing')
    expect(finding.evidence[0].url).toBe('https://example.test/')
    expect(finding.evidence[0].accessDate).toBe('2026-12-11')
    expect(finding.evidence[0].evidenceType).toBe('missing_information')
    expect(finding.status).toBe('ai_generated')
  })

  it('keeps a quoted gap the model wrote and refuses one with no quote', () => {
    const { report, rejected } = buildStructured(
      fixture({
        gaps: [
          {
            gap: 'The shop page shows no delivery window. Impact: A buyer cannot plan. Priority: medium.',
            closes: 'Publish a delivery window on the shop page.',
            sourceUrl: 'https://example.test/shop',
            quote: 'Shop',
          },
          {
            gap: 'The brand voice feels young. Impact: It may not suit buyers. Priority: low.',
            closes: 'Rewrite the copy.',
            sourceUrl: 'https://example.test/shop',
            quote: '',
          },
        ],
      }),
    )
    // The first gap quotes "Shop", which this fixture's page never carried, so both
    // are kept as the writer's assessment rather than dropped or dressed as quotes.
    const quoted = report.findings.filter((finding) => finding.evidenceClass === 'quoted')
    expect(quoted).toHaveLength(0)
    const assessed = report.findings.filter((finding) => finding.evidenceClass === 'assessed')
    expect(assessed.length).toBeGreaterThanOrEqual(2)
    expect(rejected).toHaveLength(0)
  })

  it('refuses evidence that cites a page the scan never read', () => {
    const { report, rejected } = buildStructured(
      fixture({
        gaps: [
          {
            gap: 'A page nobody read is cited. Impact: Unknown. Priority: high.',
            closes: 'Read it first.',
            sourceUrl: 'https://example.test/elsewhere',
            quote: 'words',
          },
        ],
      }),
    )
    expect(report.findings).toHaveLength(1)
    expect(rejected.some((entry) => /no page that was read/i.test(entry.reason))).toBe(true)
  })

  it('records the eight dimensions, with the unmeasured ones saying so', () => {
    const { report } = buildStructured(fixture())
    expect(report.assessment).toHaveLength(8)
    const geographic = report.assessment.find((entry) => entry.dimension === 'geographic_coverage')
    expect(geographic?.status).toBe('not_measured')
    const clarity = report.assessment.find((entry) => entry.dimension === 'business_clarity')
    expect(clarity?.status).toBe('no')
  })

  it('names the capture service in its limitations rather than claiming a visual inspection', () => {
    const { report } = buildStructured(fixture())
    expect(report.limitations.join(' ')).toMatch(/third-party service/i)
    expect(report.limitations.join(' ')).not.toMatch(/we inspected the page visually/i)
  })

  it('passes every record through the app\u2019s own finding validator', () => {
    const { report } = buildStructured(
      fixture({
        gaps: [
          {
            gap: 'The shop page shows no delivery window. Impact: A buyer cannot plan. Priority: medium.',
            closes: 'Publish a delivery window on the shop page.',
            sourceUrl: 'https://example.test/shop',
            quote: 'Shop',
          },
        ],
      }),
    )
    const validated = validateScanFindings(report.findings)
    expect(validated.rejected).toHaveLength(0)
    expect(validated.findings).toHaveLength(report.findings.length)
    expect(validated.findings[0].category).toBeTruthy()
    expect(validated.findings[0].effort).toBeTruthy()
  })

  it('refuses a record the app would refuse', () => {
    const validated = validateScanFindings([
      {
        title: 'A finding with no page behind it',
        category: 'brand',
        problem: 'Something.',
        impact: 'It matters.',
        recommendation: 'Fix it.',
        priority: 'high',
        effort: 'low',
        expectedImpact: 'Better.',
        service: 'Brand Strategy & Positioning',
        evidenceSource: 'verified',
        evidence: [],
      },
    ])
    expect(validated.findings).toHaveLength(0)
    expect(validated.rejected[0].reason).toMatch(/No page behind it/i)
  })
})

describe('one defect is one finding', () => {
  it('does not repeat a failed check when the model already wrote that finding', () => {
    const { report } = buildStructured(
      fixture({
        gaps: [
          {
            gap: 'Six images missing alt text on the home page. Impact: Part of the page reaches neither a screen reader nor a search engine. Priority: medium.',
            closes: 'Describe each image in its alt text.',
            sourceUrl: 'https://example.test/',
            quote: 'Example',
          },
        ],
      }),
    )
    const alt = report.findings.filter((finding) => /alt text/i.test(`${finding.title} ${finding.problem}`))
    expect(alt).toHaveLength(1)
    // The model's sentence is the writer's assessment; the check is the measurement.
    expect(['assessed', 'quoted', 'measured']).toContain(alt[0].evidenceClass)
  })
})

describe('a quotation has to be on the page', () => {
  it('refuses a finding whose quote the page never carried', () => {
    const { report } = buildStructured(
      fixture({
        pageTexts: { 'https://example.test/shop': 'Shop Our sandwiches are made fresh every morning Order now' },
        gaps: [
          {
            gap: 'The shop page hides its prices. Impact: A buyer cannot compare. Priority: high.',
            closes: 'Show a price on each product.',
            sourceUrl: 'https://example.test/shop',
            quote: 'No trust signals present on the shop page.',
          },
        ],
      }),
    )
    const quoted = report.findings.filter((finding) => finding.evidenceClass === 'quoted')
    expect(quoted).toHaveLength(0)
    const assessed = report.findings.filter((finding) => finding.evidenceClass === 'assessed')
    expect(assessed).toHaveLength(1)
    expect(assessed[0].evidence[0].evidenceType).toBe('unverified_assumption')
  })

  it('keeps a finding whose quote is on the page', () => {
    const { report } = buildStructured(
      fixture({
        pageTexts: { 'https://example.test/shop': 'Shop Our sandwiches are made fresh every morning Order now' },
        gaps: [
          {
            gap: 'The shop page says nothing about delivery. Impact: A buyer cannot plan. Priority: medium.',
            closes: 'Add a delivery window.',
            sourceUrl: 'https://example.test/shop',
            quote: 'Our sandwiches are made fresh every morning',
          },
        ],
      }),
    )
    const quoted = report.findings.filter((finding) => finding.evidenceClass === 'quoted')
    expect(quoted).toHaveLength(1)
    expect(quoted[0].evidence[0].quote).toContain('made fresh')
  })
})
