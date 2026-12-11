import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ScanCheck, ScanReport } from '@/domain/scan'
import { absenceFor, everyFinding, readCheck } from '@/features/scan/reportModel'
import {
  AUTHOR,
  BUSINESS_WHATSAPP,
  failedChecksWithoutFinding,
  gateReport,
  reportCopy,
  reportFacts,
  sortFindings,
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

const sitemapMissing: ScanCheck = {
  id: 'sitemap',
  label: 'A sitemap search engines can read',
  state: 'fail',
  detail: 'No sitemap.xml found.',
  evidenceUrl: 'https://example.com/sitemap.xml',
  closes: 'Publish a sitemap.xml.',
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

  it('records the request behind an absence, because a missing file cannot be quoted', () => {
    const { findings } = everyFinding(report({ checks: [sitemapMissing] }))
    expect(findings).toHaveLength(1)
    expect(findings[0].assertsAbsence).toBe(true)
    expect(findings[0].evidence.kinds).toContain('checked_absent')
    expect(findings[0].evidence.absent).toEqual({
      url: 'https://example.com/sitemap.xml',
      result: 'No sitemap.xml found.',
      at: '2026-12-11T08:00:00.000Z',
    })
  })

  it('uses the status the pass got when it has one', () => {
    const { findings } = everyFinding(
      report({
        checks: [sitemapMissing],
        pages: [page('https://example.com/', 200), { ...page('https://example.com/sitemap.xml', 404), kind: 'sitemap' as const }],
      }),
    )
    expect(findings[0].evidence.absent?.result).toBe('404')
  })
})

describe('sorting findings', () => {
  const sortOf = (overrides: Partial<ScanReport> = {}) => sortFindings(report(overrides), everyFinding(report(overrides)).findings)

  it('verifies a finding whose page was read and which carries evidence', () => {
    const sorted = sortOf()
    expect(sorted.verified).toHaveLength(1)
    expect(sorted.unverified).toHaveLength(0)
    expect(sorted.failed).toHaveLength(0)
  })

  it('verifies a "no sitemap" from the request the pass made', () => {
    const sorted = sortOf({ checks: [sitemapMissing] })
    expect(sorted.verified).toHaveLength(1)
    expect(sorted.unverified).toHaveLength(0)
  })

  it('demotes a finding argued from a page that did not answer 200, and still reports it', () => {
    const sorted = sortOf({
      checks: [{ ...failing, evidenceUrl: 'https://example.com/429' }],
      pages: [page('https://example.com/', 200), page('https://example.com/429', 429)],
    })
    expect(sorted.verified).toHaveLength(0)
    expect(sorted.unverified).toHaveLength(1)
    expect(sorted.unverified[0].reason).toContain('429')
  })

  it('drops a positive claim that rests on a request which came back empty', () => {
    const r = report({ checks: [sitemapMissing] })
    const claim = { ...readCheck(sitemapMissing, 0, null, absenceFor(r, sitemapMissing)), assertsAbsence: false }
    const sorted = sortFindings(r, [claim])
    expect(sorted.failed).toHaveLength(1)
    expect(sorted.verified).toHaveLength(0)
    expect(sorted.failed[0].reason).toContain('came back empty')
  })

  it('drops an absence claim whose request went somewhere else', () => {
    const check = { ...sitemapMissing, evidenceUrl: 'https://example.com/robots.txt' }
    const r = report({ checks: [check] })
    const finding = { ...readCheck(check, 0, null, absenceFor(r, check)), sourceUrl: 'https://example.com/sitemap.xml' }
    const sorted = sortFindings(r, [finding])
    expect(sorted.failed).toHaveLength(1)
    expect(sorted.failed[0].reason).toContain('robots.txt')
  })
})

describe('a report whose home page answered 404', () => {
  // The talabat.com/eg shape: the body never came back, so the content checks
  // cannot claim anything about the page, while the sitemap request is a fact.
  const talabat = report({
    checks: [
      { id: 'reachable', label: 'The home page answers', state: 'fail', detail: 'The home page did not answer (404).', evidenceUrl: 'https://www.talabat.com/eg', closes: 'Fix the address.' },
      { id: 'title', label: 'A title a search engine can read', state: 'fail', detail: 'No title tag found.', evidenceUrl: 'https://www.talabat.com/eg', closes: 'Write a title.' },
      { id: 'menu', label: 'A menu a buyer can read', state: 'fail', detail: 'No menu page is linked from the pages read.', evidenceUrl: 'https://www.talabat.com/eg', closes: 'Link the menu.' },
      { ...sitemapMissing, evidenceUrl: 'https://www.talabat.com/sitemap.xml' },
    ],
    pages: [page('https://www.talabat.com/eg', 404)],
  })

  it('renders: the sitemap claim is verified and the page-content claims are unverified', () => {
    const sorted = sortFindings(talabat, everyFinding(talabat).findings)
    const titles = sorted.verified.map((finding) => finding.title)
    expect(titles.join(' ')).toContain('sitemap')
    expect(sorted.verified.some((finding) => finding.evidence.absent?.result === '404')).toBe(true)
    expect(sorted.unverified.map((verdict) => verdict.finding.title).join(' ')).toContain('title')
    expect(sorted.unverified.every((verdict) => verdict.reason.includes('404'))).toBe(true)
    expect(sorted.failed).toHaveLength(0)
  })

  it('says in the copy how many items it could not verify and that they are not counted', () => {
    const sorted = sortFindings(talabat, everyFinding(talabat).findings)
    const facts = reportFacts(talabat, sorted.verified, sorted.unverified.length)
    const copy = reportCopy(facts)
    expect(copy.unverified).toContain('could not be verified')
    expect(copy.unverified).toContain('not counted')
  })
})

describe('gate', () => {
  const run = (overrides: Partial<ScanReport> = {}, author: AuthorBlockData = AUTHOR) => {
    const r = report(overrides)
    const { findings } = everyFinding(r)
    const sorted = sortFindings(r, findings)
    const copy = reportCopy(reportFacts(r, sorted.verified, sorted.unverified.length))
    return gateReport(r, findings, copy, author)
  }

  it('has nothing to say about a report whose findings, numbers and author hold', () => {
    expect(run().issues).toEqual([])
  })

  it('flags a sentence that states a number the run does not have', () => {
    const r = report()
    const { findings } = everyFinding(r)
    const sorted = sortFindings(r, findings)
    const copy = { ...reportCopy(reportFacts(r, sorted.verified, sorted.unverified.length)), checks: '9 checks ran: 7 passed, 2 failed.' }
    expect(gateReport(r, findings, copy).issues.map((issue) => issue.rule)).toContain('numbers-match-the-run')
  })

  it('flags a report with no author block', () => {
    expect(run({}, { name: '', what: '', contact: '', contactLabel: '' }).issues.map((issue) => issue.rule)).toContain(
      'author-block',
    )
  })

  it('names a failed check that no finding shows', () => {
    const r = report()
    const orphan: ScanCheck = { ...failing, id: 'headline', label: 'A first line a buyer can read', detail: 'No heading.', closes: 'Add one.' }
    const withOrphan = { ...r, checks: [orphan] }
    const { findings } = everyFinding(r)
    expect(failedChecksWithoutFinding(withOrphan, findings)).toHaveLength(1)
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

  it('flags a report that prints any other number', () => {
    const r = report()
    const { findings } = everyFinding(r)
    const sorted = sortFindings(r, findings)
    const copy = reportCopy(reportFacts(r, sorted.verified, sorted.unverified.length))
    const wrong = { ...AUTHOR, contact: 'https://wa.me/201080856854' }
    expect(gateReport(r, findings, copy, wrong).issues.map((issue) => issue.rule)).toContain('author-contact')
  })
})
