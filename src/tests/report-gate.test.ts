import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ScanCheck, ScanReport } from '@/domain/scan'
import { everyFinding } from '@/features/scan/reportModel'
import {
  AUTHOR,
  BUSINESS_WHATSAPP,
  failedChecksWithoutFinding,
  gateReport,
  reportCopy,
  reportFacts,
  type AuthorBlockData,
} from '@/features/scan/reportGate'

const page = (url: string, status: number | null, screenshotUrl: string | null = null) => ({
  url,
  kind: 'home' as const,
  status,
  title: 'A page',
  description: '',
  h1: '',
  words: 100,
  images: 10,
  imagesWithoutAlt: 6,
  prices: [],
  hasForm: false,
  screenshotUrl,
})

const failing: ScanCheck = {
  id: 'alt',
  label: 'Images a buyer or a search engine can read',
  state: 'fail',
  detail: '6 of 90 images on the home page have no alt text.',
  evidenceUrl: 'https://example.com/',
  closes: 'Describe each image in its alt text.',
}

function report(overrides: Partial<ScanReport> = {}): ScanReport {
  return {
    url: 'https://example.com',
    finalUrl: 'https://example.com',
    fetchedAt: '2026-12-11T08:00:00.000Z',
    business: { name: 'Example', whatItIs: 'A shop.', audience: 'Buyers.' },
    buyerView: [],
    gaps: [],
    actions: [],
    checks: [failing],
    pages: [page('https://example.com/', 200, 'https://img.example/render.png')],
    model: { used: true, name: 'm', note: 'answered' },
    ...overrides,
  }
}

describe('evidence model', () => {
  it('keeps a failing check as a finding when no gap talks about it', () => {
    const { findings } = everyFinding(report())
    expect(findings).toHaveLength(1)
    expect(findings[0].evidence.kinds).toContain('measured')
    expect(findings[0].evidence.measured).toBe('6 of 90 images on the home page have no alt text.')
  })

  it('gives a gap the measured value of the check it speaks about', () => {
    const { findings } = everyFinding(
      report({
        gaps: [
          {
            gap: 'Images missing alt attributes on the home page. Impact: screen readers skip them. Priority: medium',
            closes: 'Add alt text.',
            sourceUrl: 'https://example.com/',
            quote: '',
          },
        ],
      }),
    )
    expect(findings).toHaveLength(1)
    expect(findings[0].evidence.kinds).toContain('measured')
    expect(findings[0].evidence.quote).toBe('')
  })

  it('lists an item it cannot evidence as a limit instead of deleting it', () => {
    const { findings, limits } = everyFinding(
      report({
        checks: [],
        gaps: [{ gap: 'Something is off. Impact: unknown. Priority: low', closes: '', sourceUrl: null, quote: '' }],
      }),
    )
    expect(findings).toHaveLength(0)
    expect(limits).toHaveLength(1)
  })
})

describe('gate', () => {
  const pass = (overrides: Partial<ScanReport> = {}, author: AuthorBlockData = AUTHOR) => {
    const r = report(overrides)
    const { findings } = everyFinding(r)
    const copy = reportCopy(reportFacts(r, findings))
    return gateReport(r, findings, copy, author)
  }

  it('passes a report whose findings, numbers, evidence and author all hold', () => {
    expect(pass().failures).toEqual([])
    expect(pass().ok).toBe(true)
  })

  it('blocks a finding argued from a page that did not answer 200', () => {
    const result = pass({
      gaps: [
        {
          gap: 'No heading on the page. Impact: the first line says nothing. Priority: high',
          closes: 'Add a heading.',
          sourceUrl: 'https://example.com/',
          quote: 'no heading',
        },
      ],
      pages: [page('https://example.com/', 429, null)],
    })
    expect(result.ok).toBe(false)
    expect(result.failures.map((failure) => failure.rule)).toContain('finding-page-read')
  })

  it('blocks a sentence that states a number the run does not have', () => {
    const r = report()
    const { findings } = everyFinding(r)
    const copy = { ...reportCopy(reportFacts(r, findings)), checks: '9 checks ran: 7 passed, 2 failed.' }
    const result = gateReport(r, findings, copy)
    expect(result.ok).toBe(false)
    expect(result.failures.map((failure) => failure.rule)).toContain('numbers-match-the-run')
  })

  it('blocks a report with no author block', () => {
    const result = pass({}, { name: '', what: '', contact: '', contactLabel: '' })
    expect(result.failures.map((failure) => failure.rule)).toContain('author-block')
  })

  it('blocks a failed check that no finding shows', () => {
    const r = report()
    const orphan: ScanCheck = { ...failing, id: 'headline', label: 'A first line a buyer can read', detail: 'No heading.', closes: 'Add one.' }
    const withOrphan = { ...r, checks: [orphan] }
    const { findings } = everyFinding(r)
    expect(failedChecksWithoutFinding(withOrphan, findings)).toHaveLength(1)
    const copy = reportCopy(reportFacts(withOrphan, findings))
    const result = gateReport(withOrphan, findings, copy)
    expect(result.failures.map((failure) => failure.rule)).toContain('every-failed-check-shown')
  })

  it('blocks a sitemap "not found" that never names the address it read', () => {
    const result = pass({
      checks: [
        failing,
        { id: 'sitemap', label: 'A sitemap search engines can read', state: 'fail', detail: 'No sitemap.', evidenceUrl: null, closes: '' },
      ],
    })
    expect(result.failures.map((failure) => failure.rule)).toContain('sitemap-and-robots-followed')
  })

  it('does not carry the apology sentence anywhere in the report template', () => {
    const source = readFileSync('src/features/scan/AuditReport.tsx', 'utf8')
    expect(source.toLowerCase()).not.toContain('did not come back')
    expect(source.toLowerCase()).not.toContain('did not render')
  })
})

describe('the number on a client report', () => {
  it('is his business number, digit for digit', () => {
    // Source: /memory/entities/people/moustafa-ghazi.md, business_whatsapp.
    expect(BUSINESS_WHATSAPP).toBe('201080576854')
    expect(AUTHOR.contact).toBe('https://wa.me/201080576854')
  })

  it('blocks a report that prints any other number', () => {
    const r = report()
    const { findings } = everyFinding(r)
    const copy = reportCopy(reportFacts(r, findings))
    const wrong = { ...AUTHOR, contact: 'https://wa.me/201080856854' }
    const result = gateReport(r, findings, copy, wrong)
    expect(result.failures.map((failure) => failure.rule)).toContain('author-contact')
  })
})
