import type { AuditCategoryKey, Business, Effort, EvidenceSource, Priority } from './types'

/**
 * A site scan: the one input the app asks for, and the readable report it gives back.
 *
 * The shape mirrors what the `scan-site` edge function answers. Nothing in here is a
 * score: the report is sentences, each one pointing at the page it came from, and
 * anything the site did not say is marked "not known" rather than filled in.
 */
export type ScanCheckState = 'pass' | 'fail' | 'unknown'

export interface ScanCheck {
  id: string
  label: string
  state: ScanCheckState
  detail: string
  evidenceUrl: string | null
  closes: string
}

export interface ScanPage {
  url: string
  kind: 'home' | 'about' | 'shop' | 'contact' | 'terms' | 'sitemap' | 'extra'
  status: number | null
  title: string
  description: string
  h1: string
  words: number
  images: number
  imagesWithoutAlt: number
  prices: string[]
  hasForm: boolean
  error?: string
  /** A capture of this page from the third-party render service, or null when it
   *  did not come back. Not a visual inspection by this tool. */
  screenshotUrl?: string | null
}

export interface ScanBusiness {
  name: string
  whatItIs: string
  audience: string
}

export interface ScanBuyerPoint {
  text: string
  sourceUrl: string | null
  quote: string
}

export interface ScanGap {
  gap: string
  closes: string
  sourceUrl: string | null
  quote: string
}

export interface ScanAction {
  order: number
  text: string
  sourceUrl: string | null
}

export interface ScanModelState {
  used: boolean
  name: string | null
  note: string
  /** ready: a written reading is in the report. off: the report is composed from
   *  the checks on purpose. failed: a reading was wanted and did not arrive. */
  mode?: 'ready' | 'off' | 'pending' | 'failed'
}

export interface ScanReport {
  url: string
  finalUrl: string
  fetchedAt: string
  business: ScanBusiness
  buyerView: ScanBuyerPoint[]
  gaps: ScanGap[]
  actions: ScanAction[]
  checks: ScanCheck[]
  pages: ScanPage[]
  /** Businesses measured with the same checks, side by side with this one. */
  competitors?: ScanCompetitor[]
  /** When the comparator set was read. */
  competitorsReadAt?: string
  model: ScanModelState
  /**
   * The same reading as data: business understanding, pages read, the
   * eight-dimension assessment, findings with their evidence references,
   * limitations and recommendations. Absent on a scan stored before the
   * scanner produced it.
   */
  structured?: ScanStructured
  /** Entries the structured layer refused, with the reason. Kept so a rejected
   *  finding is visible to the consultant rather than silently dropped. */
  structuredRejected?: ScanRejection[]
  error?: string
}

export type ScanBusinessClass = 'restaurant' | 'retail' | 'service' | 'b2b' | 'unknown'
export type ScanDimensionStatus = 'yes' | 'partial' | 'no' | 'not_measured'
export type ScanEvidenceType =
  | 'verified_website_content'
  | 'website_stated_claim'
  | 'missing_information'
  | 'unverified_assumption'
  | 'not_measured'

export interface ScanEvidenceRef {
  url: string
  pageTitle: string
  accessDate: string
  quote: string
  evidenceType: ScanEvidenceType
}

/** One finding as a record, in the same field names as the app's Finding type. */
export interface ScanFindingRecord {
  id: string
  title: string
  category: AuditCategoryKey
  problem: string
  impact: string
  recommendation: string
  priority: Priority
  effort: Effort
  expectedImpact: string
  service: string
  evidenceSource: EvidenceSource
  evidence: ScanEvidenceRef[]
  status: 'ai_generated'
}

export interface ScanInspectedPage {
  title: string
  url: string
  accessDate: string
  status: 'read' | 'partial' | 'failed' | 'not_found'
  kind: string
  httpStatus: number | null
  words: number
}

export interface ScanAssessment {
  dimension: string
  status: ScanDimensionStatus
  observation: string
  evidenceUrls: string[]
}

export interface ScanBusinessUnderstanding {
  businessName: string
  businessClass: ScanBusinessClass
  businessModel: string[]
  targetAudience: string
  geographicMarket: string
  productsServices: string[]
  valueProposition: string
  conversionActions: string[]
  unknownInformation: string[]
}

export interface ScanRecommendation {
  order: number
  horizon: 'now' | 'next' | 'later' | ''
  text: string
  sourceUrl: string | null
}

export interface ScanStructured {
  auditType: 'website_intelligence'
  url: string
  finalUrl: string
  accessDate: string
  businessUnderstanding: ScanBusinessUnderstanding
  inspectedPages: ScanInspectedPage[]
  assessment: ScanAssessment[]
  findings: ScanFindingRecord[]
  competitors: unknown[]
  comparison: unknown[]
  limitations: string[]
  recommendations: ScanRecommendation[]
}

export interface ScanRejection {
  index: number
  reason: string
}

/**
 * One comparator, measured with exactly the checks the client's own report ran.
 * Nothing is scored: a row either has a value on both sides or says it does not.
 */
export interface ScanCompetitor {
  url: string
  finalUrl: string
  businessName: string
  readAt: string
  reached: boolean
  error?: string
  currency: string | null
  prices: string[]
  /** Why this business counts as a peer, in one line, from what was read. */
  reason?: string
  checks: { id: string; label: string; state: 'pass' | 'fail' | 'unknown'; detail: string; evidenceUrl: string | null }[]
}

export interface SiteScan {
  id: string
  url: string
  businessId: string | null
  businessName: string
  report: ScanReport
  createdBy: string
  createdAt: string
  /** The client link slug, or null when this report is not shared. */
  shareSlug?: string | null
  /** When the link was revoked, if it was. A revoked link stops answering. */
  revokedAt?: string | null
}

/** What a client sees behind a share link: the report and nothing else. */
export interface SharedScan {
  /** The stored revision the share function returned, when the database has one. */
  revision?: number | null
  /** Not sent to the public page: a client link carries no scan id. */
  id?: string
  url: string
  businessName: string
  report: ScanReport
  createdAt: string
}

export interface SiteScanWrite {
  url: string
  businessId: string | null
  businessName: string
  report: ScanReport
}

const UNKNOWN_MARKERS = ['not known', 'not recorded']

/** True when the sentence says the site did not answer something. */
export function isUnknown(value: string): boolean {
  const lower = (value || '').toLowerCase().trim()
  return lower.length === 0 || UNKNOWN_MARKERS.some((marker) => lower.startsWith(marker))
}

/** The label under an evidence line: the host and path, not the whole URL. */
export function evidenceLabel(url: string | null): string {
  if (!url) return 'No page'
  try {
    const parsed = new URL(url)
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '')
    return `${parsed.hostname.replace(/^www\./, '')}${path}`
  } catch {
    return url
  }
}

/** The line that signs the report. The client sees the brand, never the model. */
export const BRAND_LINE = 'GROMETRIX by Ben Ghazi Group | Ahmed Bagoury'

/** A report without a written reading is not a finished report, and it says so. */
export const INCOMPLETE_LINE =
  'The written reading for this scan is still being prepared. Everything below is what the checks measured: what the pages say, what is broken, and what closes each gap. The reading appears here when it is ready.'

/** True when the written reading failed: the report must not read as finished. */
export function readingIncomplete(report: ScanReport): boolean {
  if (report.model?.used) return false
  // A report composed from the checks on purpose is complete, not broken.
  return report.model?.mode !== 'off'
}

export function modelSummary(report: ScanReport): string {
  if (report.model.used) return BRAND_LINE
  if (report.error) return report.error
  return INCOMPLETE_LINE
}

/** Counts for the summary line. Failing checks are what the report turns into gaps. */
export function scanCounts(report: ScanReport): { pages: number; failing: number; passing: number; unknown: number } {
  return {
    pages: report.pages.filter((page) => page.status !== null && page.status < 400).length,
    failing: report.checks.filter((check) => check.state === 'fail').length,
    passing: report.checks.filter((check) => check.state === 'pass').length,
    unknown: report.checks.filter((check) => check.state === 'unknown').length,
  }
}

/** The title the business record gets when the scan creates one. */
export function businessNameFor(report: ScanReport, business?: Business | null): string {
  if (business?.name) return business.name
  const name = (report.business?.name ?? '').trim()
  if (name) return name.slice(0, 120)
  try {
    return new URL(report.finalUrl || report.url).hostname.replace(/^www\./, '')
  } catch {
    return report.url
  }
}

/** Normalises what a person pastes: a bare domain becomes an https address. */
export function normaliseScanUrl(input: string): string | null {
  const raw = (input ?? '').trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

/** The page record a finding cites, matched on the URL. */
export function pageFor(report: ScanReport, url: string | null): ScanPage | null {
  if (!url) return null
  const trim = (value: string) => value.replace(/\/$/, '')
  return report.pages.find((page) => trim(page.url) === trim(url)) ?? null
}

/** The page a finding cites, when the report has one. */
export function screenshotFor(report: ScanReport, url: string | null): string | null {
  return pageFor(report, url)?.screenshotUrl ?? null
}
