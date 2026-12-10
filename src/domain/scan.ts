import type { Business } from './types'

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
  /** A real render of this page, or null when the render did not come back. */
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
  model: ScanModelState
  error?: string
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
  id: string
  url: string
  businessName: string
  report: ScanReport
  createdAt: string
}

/** A readable slug from the business name plus a short random suffix. */
export function makeShareSlug(businessName: string): string {
  const base = businessName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const suffix = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 4).padEnd(4, '0')
  return `${base || 'report'}-${suffix}`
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

/** A short, honest line about where the written analysis came from. */
export function modelSummary(report: ScanReport): string {
  if (report.model.used) return `Written reading by ${report.model.name ?? 'the model'}, every point tied to the page it came from.`
  if (report.error) return report.error
  return report.model.note || 'Mechanical checks only: no written analysis without a model key.'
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

/** The real render of the page a finding cites, or null when there is none. */
export function screenshotFor(report: ScanReport, url: string | null): string | null {
  return pageFor(report, url)?.screenshotUrl ?? null
}
