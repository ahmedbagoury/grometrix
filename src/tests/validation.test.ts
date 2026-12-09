import { describe, expect, it } from 'vitest'
import { validateAIResponse, validateBusiness, validateFinding, validateUpload } from '@/domain/validation'

const validFinding = {
  title: 'Missing conversion tracking',
  category: 'marketing' as const,
  problem: 'No form events are recorded.',
  evidence: 'Analytics property inspected.',
  evidenceSource: 'verified' as const,
  evidenceReference: 'analytics',
  impact: 'Spend cannot be tied to leads.',
  recommendation: 'Add the form event.',
  priority: 'high' as const,
  effort: 'low' as const,
  expectedImpact: 'Cost per lead becomes visible.',
  service: 'Performance marketing',
}

describe('validateFinding', () => {
  it('accepts a complete finding', () => {
    expect(validateFinding(validFinding).valid).toBe(true)
  })

  it('requires evidence unless the source is missing information', () => {
    const withoutEvidence = { ...validFinding, evidence: '' }
    expect(validateFinding(withoutEvidence).valid).toBe(false)
    expect(validateFinding({ ...withoutEvidence, evidenceSource: 'missing' }).valid).toBe(true)
  })

  it('requires a recommendation and an impact', () => {
    const result = validateFinding({ ...validFinding, recommendation: ' ', impact: '' })
    expect(result.valid).toBe(false)
    expect(result.errors.recommendation).toBeDefined()
    expect(result.errors.impact).toBeDefined()
  })
})

describe('validateBusiness', () => {
  it('requires the fields the assessment depends on', () => {
    const result = validateBusiness({
      name: '',
      industry: '',
      businessType: '',
      location: '',
      website: '',
      description: '',
      targetAudience: '',
      goals: '',
    })
    expect(result.valid).toBe(false)
    expect(Object.keys(result.errors).length).toBeGreaterThan(3)
  })

  it('rejects a website without a protocol', () => {
    const result = validateBusiness({
      name: 'Co',
      industry: 'Software',
      businessType: 'SaaS',
      location: '',
      website: 'example.com',
      description: 'd',
      targetAudience: 'a',
      goals: 'g',
    })
    expect(result.errors.website).toBeDefined()
  })
})

describe('validateUpload', () => {
  it('accepts a normal document', () => {
    expect(validateUpload({ name: 'brand.pdf', size: 1024 }).valid).toBe(true)
  })

  it('rejects unsupported types and oversized files', () => {
    expect(validateUpload({ name: 'script.exe', size: 1024 }).valid).toBe(false)
    expect(validateUpload({ name: 'big.pdf', size: 40 * 1024 * 1024 }).valid).toBe(false)
  })
})

describe('validateAIResponse', () => {
  it('accepts a well formed provider response', () => {
    const result = validateAIResponse({ findings: [validFinding] })
    expect(result.findings).toHaveLength(1)
    expect(result.rejected).toHaveLength(0)
  })

  it('rejects unknown categories, priorities and evidence sources', () => {
    const result = validateAIResponse({
      findings: [
        { ...validFinding, category: 'vibes' },
        { ...validFinding, priority: 'urgent' },
        { ...validFinding, evidenceSource: 'guessed' },
      ],
    })
    expect(result.findings).toHaveLength(0)
    expect(result.rejected).toHaveLength(3)
  })

  it('rejects a response that is not a findings array', () => {
    expect(validateAIResponse('nope').findings).toHaveLength(0)
    expect(validateAIResponse({ result: 'text' }).rejected[0].reason).toContain('findings array')
  })
})
