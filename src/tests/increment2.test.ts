import { describe, expect, it } from 'vitest'
import type { Business, Competitor } from '@/domain/types'
import {
  competitorComparison,
  competitorCoverage,
  competitorSummary,
  normaliseAnalysis,
  normaliseSocials,
  socialHref,
} from '@/domain/competitors'
import { addAudienceLine, audienceGaps, suggestAudienceSegments } from '@/domain/audience'
import { excerptFrom, normaliseExtractedText } from '@/domain/extract'

const business = (overrides: Partial<Business> = {}): Business => ({
  id: 'biz-1',
  clientId: 'cli-1',
  name: 'Test Co',
  industry: 'Software',
  businessType: 'B2B SaaS',
  businessModel: 'B2B subscription',
  companySize: '11-25',
  location: 'Cairo, Egypt',
  website: 'https://test.example',
  storeUrl: '',
  landingPages: '',
  socials: { linkedin: '', instagram: '', facebook: '', x: '', other: '' },
  description: 'A test business selling a dashboard.',
  productsServices: 'Subscription dashboard',
  targetAudience: 'Operations directors in Cairo',
  competitorCountEstimate: 4,
  goals: 'Grow',
  stage: 'growing',
  createdAt: '',
  updatedAt: '',
  ...overrides,
})

const competitor = (overrides: Partial<Competitor> = {}): Competitor => ({
  id: 'cmp-1',
  businessId: 'biz-1',
  clientId: 'cli-1',
  name: 'Rival',
  website: 'https://rival.example',
  socials: normaliseSocials({ linkedin: 'rival' }),
  relationship: 'direct',
  notes: '',
  analysis: normaliseAnalysis(null),
  approximate: false,
  createdAt: '',
  updatedAt: '',
  ...overrides,
})

describe('competitor coverage', () => {
  it('reports nothing when neither an estimate nor records exist', () => {
    const coverage = competitorCoverage(0, [])
    expect(coverage.state).toBe('not_started')
    expect(coverage.unmapped).toBeNull()
  })

  it('gives no percentage when records exist but the market is not estimated', () => {
    const coverage = competitorCoverage(0, [competitor()])
    expect(coverage.percent).toBe(0)
    expect(coverage.unmapped).toBeNull()
    expect(coverage.state).toBe('partial')
  })

  it('counts what is still unmapped against the estimate', () => {
    const coverage = competitorCoverage(5, [competitor(), competitor({ id: 'cmp-2' })])
    expect(coverage.mapped).toBe(2)
    expect(coverage.percent).toBe(40)
    expect(coverage.unmapped).toBe(3)
    expect(coverage.state).toBe('partial')
  })

  it('flags a set larger than the estimate instead of hiding it', () => {
    const coverage = competitorCoverage(2, [competitor(), competitor({ id: 'cmp-2' }), competitor({ id: 'cmp-3' })])
    expect(coverage.state).toBe('over')
    expect(
      competitorSummary(business({ competitorCountEstimate: 2 }), [
        competitor(),
        competitor({ id: 'cmp-2' }),
        competitor({ id: 'cmp-3' }),
      ]),
    ).toContain('estimate needs updating')
  })
})

describe('competitor comparison', () => {
  it('leaves a cell empty rather than inventing analysis', () => {
    const comparison = competitorComparison(business(), [competitor()])
    const pricing = comparison.rows.find((row) => row.key === 'pricing')
    expect(pricing?.cells[0].value).toBe('')
    expect(pricing?.recorded).toBe(0)
  })

  it('names a gap only where competitors have a field and the client does not', () => {
    const analysed = competitor({
      analysis: normaliseAnalysis({ pricing: 'Published tiers', source: 'manual' }),
    })
    const comparison = competitorComparison(business({ description: 'Has positioning' }), [analysed])
    expect(comparison.gaps.some((gap) => gap.startsWith('Pricing:'))).toBe(true)
    expect(comparison.gaps.some((gap) => gap.startsWith('Positioning:'))).toBe(false)
  })

  it('says which competitors still have no analysis', () => {
    const comparison = competitorComparison(business(), [competitor({ name: 'Alpha' }), competitor({ id: 'cmp-2', name: 'Beta' })])
    expect(comparison.gaps.some((gap) => gap.includes('Alpha') && gap.includes('Beta'))).toBe(true)
  })
})

describe('social links', () => {
  it('turns a handle into a profile link', () => {
    expect(socialHref('instagram', '@brand')).toBe('https://instagram.com/brand')
    expect(socialHref('linkedin', 'brand')).toBe('https://linkedin.com/company/brand')
  })

  it('keeps a full URL as it is and ignores an empty value', () => {
    expect(socialHref('facebook', 'https://facebook.com/brand')).toBe('https://facebook.com/brand')
    expect(socialHref('x', '   ')).toBeNull()
  })
})

describe('audience suggestions', () => {
  it('proposes segments from the profile and explains each one', () => {
    const suggestions = suggestAudienceSegments(business())
    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions.every((suggestion) => suggestion.rationale.length > 0)).toBe(true)
    expect(suggestions.some((suggestion) => suggestion.label.includes('Cairo'))).toBe(true)
  })

  it('does not repeat a segment already written by the client', () => {
    const existing = suggestAudienceSegments(business())[0].label
    const suggestions = suggestAudienceSegments(business({ targetAudience: existing }))
    expect(suggestions.some((suggestion) => suggestion.label === existing)).toBe(false)
  })

  it('adds a line once and never duplicates it', () => {
    const once = addAudienceLine('Existing line', 'New segment')
    expect(once).toBe('Existing line\nNew segment')
    expect(addAudienceLine(once, 'New segment')).toBe(once)
  })
})

describe('audience gaps', () => {
  it('marks what a thin description does not cover', () => {
    const gaps = audienceGaps('Everyone')
    expect(gaps.filter((gap) => gap.present).length).toBe(0)
  })

  it('recognises a complete description', () => {
    const gaps = audienceGaps(
      'Operations managers at logistics firms in Cairo with 50-500 vehicles, who need route costs monthly because fuel spend is rising.',
    )
    expect(gaps.every((gap) => gap.present)).toBe(true)
  })
})

describe('document text', () => {
  it('normalises whitespace and control characters', () => {
    expect(normaliseExtractedText('  a\r\n\r\n\r\nb\u0000c  ')).toBe('a\n\nb c')
  })

  it('caps very long text and marks the truncation', () => {
    const text = normaliseExtractedText('x'.repeat(90_000))
    expect(text.endsWith('[truncated]')).toBe(true)
    expect(text.length).toBeLessThan(81_000)
  })

  it('cuts an excerpt at a sentence boundary when it can', () => {
    const excerpt = excerptFrom('First sentence here. Second sentence that goes on and on and on for a while.', 30)
    expect(excerpt).toBe('First sentence here.')
  })
})
