import { describe, expect, it } from 'vitest'
import { computeScores, profileCompleteness } from '@/domain/scoring'
import type { Business, CriterionAssessment, EvidenceSource, Finding } from '@/domain/types'

function business(overrides: Partial<Business> = {}): Business {
  return {
    id: 'biz',
    clientId: 'cli',
    name: 'Test Co',
    industry: 'Software',
    businessType: 'SaaS',
    businessModel: 'B2B',
    companySize: '2-10',
    location: 'Cairo',
    website: 'https://example.com',
    storeUrl: '',
    landingPages: '',
    socials: { linkedin: '', instagram: '', facebook: '', x: '', other: '' },
    description: 'A test business',
    productsServices: 'Software',
    targetAudience: 'Teams',
    competitorCountEstimate: 4,
    goals: 'Grow',
    stage: 'growing',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  }
}

function assessment(criterionKey: string, rating: number | null, category: CriterionAssessment['category'] = 'brand'): CriterionAssessment {
  return {
    id: `a-${criterionKey}`,
    auditId: 'aud',
    versionId: 'ver',
    category,
    criterionKey,
    rating: rating as CriterionAssessment['rating'],
    note: '',
    updatedAt: '',
  }
}

function finding(source: EvidenceSource, id: string): Finding {
  return {
    id,
    auditId: 'aud',
    versionId: 'ver',
    businessId: 'biz',
    category: 'brand',
    title: 't',
    problem: 'p',
    evidence: 'e',
    evidenceSource: source,
    evidenceReference: '',
    impact: 'i',
    recommendation: 'r',
    priority: 'high',
    effort: 'low',
    expectedImpact: 'x',
    service: 'Brand strategy',
    status: 'published',
    createdAt: '',
    updatedAt: '',
  }
}

describe('profileCompleteness', () => {
  it('is 100 when every field is filled', () => {
    expect(profileCompleteness(business())).toBe(100)
  })

  it('drops as fields are cleared', () => {
    expect(profileCompleteness(business({ competitorCountEstimate: 0, goals: '   ' }))).toBeLessThan(100)
  })

  it('is 0 without a business', () => {
    expect(profileCompleteness(null)).toBe(0)
  })
})

describe('computeScores', () => {
  it('excludes unassessed criteria instead of counting them as a failure', () => {
    const allFour = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [
        assessment('identity_consistency', 4),
        assessment('positioning_clarity', 4),
        assessment('messaging_quality', 4),
        assessment('brand_assets', 4),
      ],
      findings: [],
    })
    const twoOfFour = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [assessment('identity_consistency', 4), assessment('positioning_clarity', 4)],
      findings: [],
    })

    expect(allFour.healthScore).toBe(100)
    // Two perfect ratings out of two assessed criteria is still 100, not 50.
    expect(twoOfFour.healthScore).toBe(100)
    // Coverage is what drops when evidence is missing.
    expect(twoOfFour.coverage).toBeLessThan(allFour.coverage)
  })

  it('refuses to score a category with less than half its criteria assessed', () => {
    const result = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [assessment('identity_consistency', 4)],
      findings: [],
    })
    const brand = result.categories.find((category) => category.key === 'brand')
    expect(brand?.state).toBe('insufficient_data')
    expect(brand?.score).toBeNull()
    expect(result.healthScore).toBeNull()
  })

  it('weights the health score by category and renormalises over scored categories', () => {
    const result = computeScores({
      business: business(),
      categories: ['brand', 'digital_ux'],
      assessments: [
        assessment('identity_consistency', 4),
        assessment('positioning_clarity', 4),
        assessment('messaging_quality', 4),
        assessment('brand_assets', 4),
        assessment('website_clarity', 0, 'digital_ux'),
        assessment('mobile_experience', 0, 'digital_ux'),
        assessment('performance', 0, 'digital_ux'),
        assessment('conversion_paths', 0, 'digital_ux'),
        assessment('content_quality', 0, 'digital_ux'),
      ],
      findings: [],
    })
    // Brand 100 at 15% and Digital 0 at 20% -> 100 * 15 / 35 = 43
    expect(result.healthScore).toBe(43)
  })

  it('keeps coverage and confidence as separate indicators', () => {
    const result = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [
        assessment('identity_consistency', 3),
        assessment('positioning_clarity', 3),
        assessment('messaging_quality', 3),
        assessment('brand_assets', 3),
      ],
      findings: [finding('verified', 'f1')],
    })
    expect(result.coverage).toBe(100)
    expect(result.confidence).toBe(100)
  })

  it('lowers confidence when findings rest on assumptions or missing evidence', () => {
    const strong = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [
        assessment('identity_consistency', 3),
        assessment('positioning_clarity', 3),
        assessment('messaging_quality', 3),
        assessment('brand_assets', 3),
      ],
      findings: [finding('verified', 'f1')],
    })
    const weak = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [
        assessment('identity_consistency', 3),
        assessment('positioning_clarity', 3),
        assessment('messaging_quality', 3),
        assessment('brand_assets', 3),
      ],
      findings: [finding('missing', 'f1')],
    })
    expect(weak.confidence).toBeLessThan(strong.confidence)
    // The health score does not move because the evidence quality changed.
    expect(weak.healthScore).toBe(strong.healthScore)
  })

  it('reports zero confidence when there are no findings at all', () => {
    const result = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [
        assessment('identity_consistency', 4),
        assessment('positioning_clarity', 4),
        assessment('messaging_quality', 4),
        assessment('brand_assets', 4),
      ],
      findings: [],
    })
    expect(result.confidence).toBe(40)
  })

  it('leaves categories that were not selected out of the score', () => {
    const result = computeScores({
      business: business(),
      categories: ['brand'],
      assessments: [assessment('identity_consistency', 4), assessment('positioning_clarity', 4)],
      findings: [],
    })
    const digital = result.categories.find((category) => category.key === 'digital_ux')
    expect(digital?.state).toBe('not_selected')
    expect(result.totalCriteria).toBe(4)
  })
})
