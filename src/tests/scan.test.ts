import { describe, expect, it } from 'vitest'
import {
  businessNameFor,
  evidenceLabel,
  isUnknown,
  modelSummary,
  normaliseScanUrl,
  scanCounts,
  type ScanReport,
} from '@/domain/scan'

const report = (overrides: Partial<ScanReport> = {}): ScanReport => ({
  url: 'https://example.com/',
  finalUrl: 'https://www.example.com/',
  fetchedAt: '2026-12-10T10:00:00.000Z',
  business: { name: 'Example Ceramics', whatItIs: 'A ceramics workshop.', audience: 'Not known from the site.' },
  buyerView: [{ text: 'The shop is empty.', sourceUrl: 'https://www.example.com/shop', quote: 'Coming soon' }],
  gaps: [{ gap: 'The shop is empty.', closes: 'Publish one page per family.', sourceUrl: 'https://www.example.com/shop', quote: '' }],
  actions: [{ order: 1, text: 'Publish one page per family.', sourceUrl: 'https://www.example.com/shop' }],
  checks: [
    { id: 'title', label: 'Page title', state: 'pass', detail: 'ok', evidenceUrl: 'https://www.example.com/', closes: '' },
    { id: 'shop', label: 'A catalogue', state: 'fail', detail: 'No shop found.', evidenceUrl: null, closes: 'Publish one.' },
    { id: 'robots', label: 'Robots rules', state: 'unknown', detail: 'No robots.txt.', evidenceUrl: null, closes: '' },
  ],
  pages: [
    {
      url: 'https://www.example.com/',
      kind: 'home',
      status: 200,
      title: 'Example',
      description: 'Ceramics',
      h1: 'Handmade ceramics',
      words: 120,
      images: 4,
      imagesWithoutAlt: 2,
      prices: [],
      hasForm: false,
    },
    {
      url: 'https://www.example.com/shop',
      kind: 'shop',
      status: 404,
      title: '',
      description: '',
      h1: '',
      words: 0,
      images: 0,
      imagesWithoutAlt: 0,
      prices: [],
      hasForm: false,
    },
  ],
  model: { used: false, name: null, note: 'Mechanical checks only.' },
  ...overrides,
})

describe('scan url handling', () => {
  it('adds a scheme to a bare domain', () => {
    expect(normaliseScanUrl('tovadesigns.com')).toBe('https://tovadesigns.com/')
  })

  it('keeps an address that already has one', () => {
    expect(normaliseScanUrl('http://example.com/shop')).toBe('http://example.com/shop')
  })

  it('rejects text that is not an address', () => {
    expect(normaliseScanUrl('not a website')).toBeNull()
    expect(normaliseScanUrl('')).toBeNull()
  })
})

describe('scan evidence', () => {
  it('labels a page by host and path', () => {
    expect(evidenceLabel('https://www.example.com/shop/')).toBe('example.com/shop')
    expect(evidenceLabel('https://example.com/')).toBe('example.com')
  })

  it('says so when there is no page', () => {
    expect(evidenceLabel(null)).toBe('No page')
  })
})

describe('scan report reading', () => {
  it('treats a missing answer as not known', () => {
    expect(isUnknown('Not known from the site.')).toBe(true)
    expect(isUnknown('')).toBe(true)
    expect(isUnknown('Importers in the EU buying pallets twice a year.')).toBe(false)
  })

  it('counts pages that answered and checks by state', () => {
    expect(scanCounts(report())).toEqual({ pages: 1, failing: 1, passing: 1, unknown: 1 })
  })

  it('names the business from the report, then the domain', () => {
    expect(businessNameFor(report())).toBe('Example Ceramics')
    expect(businessNameFor(report({ business: { name: '', whatItIs: '', audience: '' } }))).toBe('example.com')
  })

  it('signs a written report with the brand and never the model', () => {
    expect(modelSummary(report())).toContain('This scan is incomplete')
    const signed = modelSummary(report({ model: { used: true, name: 'gemini-2.0-flash', note: '' } }))
    expect(signed).toBe('GROMETRIX by Ben Ghazi Group | Ahmed Bagoury')
    expect(signed).not.toContain('gemini')
  })
})
