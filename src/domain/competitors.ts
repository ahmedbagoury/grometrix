import type {
  Business,
  Competitor,
  CompetitorAnalysis,
  CompetitorAnalysisField,
  CompetitorRelationship,
} from './types'

/**
 * Competitor set, maintained by the consultant.
 *
 * The client never supplies competitors: the consultant keeps the set current, with
 * each competitor's website and social profiles, a per-competitor analysis, and a
 * comparison that shows where the client's own business differs. The analysis fields
 * are fixed in shape so a model can fill them later without any schema change; until
 * then they are filled by hand and labelled as such.
 */

export const ANALYSIS_FIELDS: { key: CompetitorAnalysisField; label: string; hint: string }[] = [
  { key: 'positioning', label: 'Positioning', hint: 'How they present themselves in one line.' },
  { key: 'audience', label: 'Audience', hint: 'Who they sell to, as far as it is observable.' },
  { key: 'pricing', label: 'Pricing', hint: 'Published prices, tiers or "quote only".' },
  { key: 'strengths', label: 'Strengths', hint: 'What they visibly do well.' },
  { key: 'weaknesses', label: 'Weaknesses', hint: 'Where they visibly fall short.' },
  { key: 'channels', label: 'Channels', hint: 'Where they reach customers: social, search, retail, sales team.' },
]

export const EMPTY_ANALYSIS: CompetitorAnalysis = {
  positioning: '',
  audience: '',
  pricing: '',
  strengths: '',
  weaknesses: '',
  channels: '',
  source: '',
  updatedAt: '',
}

export function normaliseAnalysis(input: Partial<CompetitorAnalysis> | null | undefined): CompetitorAnalysis {
  const base = { ...EMPTY_ANALYSIS, ...(input ?? {}) }
  return {
    positioning: base.positioning ?? '',
    audience: base.audience ?? '',
    pricing: base.pricing ?? '',
    strengths: base.strengths ?? '',
    weaknesses: base.weaknesses ?? '',
    channels: base.channels ?? '',
    source: base.source === 'ai' ? 'ai' : base.source === 'manual' ? 'manual' : '',
    updatedAt: base.updatedAt ?? '',
  }
}

export function analysisFilled(analysis: CompetitorAnalysis): number {
  return ANALYSIS_FIELDS.filter((field) => (analysis[field.key] ?? '').trim().length > 0).length
}

/** Social profile links kept per competitor, in the order the UI shows them. */
export const COMPETITOR_SOCIALS: { key: keyof CompetitorSocials; label: string; placeholder: string }[] = [
  { key: 'instagram', label: 'Instagram', placeholder: '@handle or profile URL' },
  { key: 'facebook', label: 'Facebook', placeholder: 'Page URL' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'Company page URL' },
  { key: 'x', label: 'X', placeholder: '@handle' },
  { key: 'tiktok', label: 'TikTok', placeholder: '@handle' },
  { key: 'other', label: 'Other', placeholder: 'Any other profile' },
]

export interface CompetitorSocials {
  instagram: string
  facebook: string
  linkedin: string
  x: string
  tiktok: string
  other: string
}

export const EMPTY_SOCIALS: CompetitorSocials = {
  instagram: '',
  facebook: '',
  linkedin: '',
  x: '',
  tiktok: '',
  other: '',
}

export function normaliseSocials(input: Partial<CompetitorSocials> | null | undefined): CompetitorSocials {
  return { ...EMPTY_SOCIALS, ...(input ?? {}) }
}

/** Turn a handle or a URL into something clickable, without inventing a domain. */
export function socialHref(key: keyof CompetitorSocials, value: string): string | null {
  const raw = (value ?? '').trim()
  if (!raw) return null
  if (/^https?:\/\//i.test(raw)) return raw
  const handle = raw.replace(/^@/, '')
  switch (key) {
    case 'instagram':
      return `https://instagram.com/${handle}`
    case 'facebook':
      return `https://facebook.com/${handle}`
    case 'linkedin':
      return `https://linkedin.com/company/${handle}`
    case 'x':
      return `https://x.com/${handle}`
    case 'tiktok':
      return `https://tiktok.com/@${handle}`
    default:
      return null
  }
}

export const COMPETITOR_RELATIONSHIP_LABELS: Record<CompetitorRelationship, string> = {
  direct: 'Direct',
  indirect: 'Indirect',
  adjacent: 'Adjacent',
}

/**
 * Coverage: how much of the known market is actually mapped. The consultant keeps
 * the estimate; coverage is the gap between it and the records, so the dashboard can
 * show what is still unknown instead of implying a complete map.
 */
export interface CompetitorCoverage {
  mapped: number
  known: number
  percent: number
  unmapped: number | null
  analysed: number
  state: 'not_started' | 'partial' | 'complete' | 'over'
}

export function competitorCoverage(knownEstimate: number, competitors: Competitor[]): CompetitorCoverage {
  const mapped = competitors.length
  const known = Math.max(0, Math.round(knownEstimate || 0))
  const analysed = competitors.filter((competitor) => analysisFilled(normaliseAnalysis(competitor.analysis)) > 0).length
  if (known === 0 && mapped === 0) {
    return { mapped, known, percent: 0, unmapped: null, analysed, state: 'not_started' }
  }
  if (known === 0) {
    // Records exist but nobody has said how big the market is: no percentage is honest.
    return { mapped, known, percent: 0, unmapped: null, analysed, state: 'partial' }
  }
  const percent = Math.min(100, Math.round((mapped / known) * 100))
  const unmapped = Math.max(0, known - mapped)
  const state: CompetitorCoverage['state'] =
    mapped === 0 ? 'not_started' : mapped > known ? 'over' : mapped === known ? 'complete' : 'partial'
  return { mapped, known, percent, unmapped, analysed, state }
}

/** One line the client can read at a glance. Never claims more than the records support. */
export function competitorSummary(business: Business | null, competitors: Competitor[]): string {
  const coverage = competitorCoverage(business?.competitorCountEstimate ?? 0, competitors)
  if (coverage.state === 'not_started') return 'No competitor set recorded yet.'
  if (coverage.known === 0) return `${coverage.mapped} competitor${coverage.mapped === 1 ? '' : 's'} recorded. Market size not estimated yet.`
  if (coverage.state === 'complete') return `${coverage.mapped} of about ${coverage.known} known competitors mapped.`
  if (coverage.state === 'over') {
    return `${coverage.mapped} mapped, more than the estimate of ${coverage.known}. The estimate needs updating.`
  }
  return `${coverage.mapped} of about ${coverage.known} known competitors mapped, ${coverage.unmapped} still to add.`
}

export function sortCompetitors(competitors: Competitor[]): Competitor[] {
  const order: CompetitorRelationship[] = ['direct', 'indirect', 'adjacent']
  return [...competitors].sort((a, b) => {
    const byRelationship = order.indexOf(a.relationship) - order.indexOf(b.relationship)
    if (byRelationship !== 0) return byRelationship
    return a.name.localeCompare(b.name)
  })
}

export interface ComparisonCell {
  competitorId: string
  name: string
  value: string
}

export interface ComparisonRow {
  key: CompetitorAnalysisField
  label: string
  /** What the client's own profile records for this dimension, or ''. */
  own: string
  cells: ComparisonCell[]
  /** How many competitors have something recorded here. */
  recorded: number
}

export interface Comparison {
  rows: ComparisonRow[]
  gaps: string[]
}

/**
 * The comparison the consultant and the client both see: one row per analysis
 * dimension, one column per competitor plus the client's own profile. `gaps` names
 * only what the records actually show is missing - it never asserts a market fact.
 */
export function competitorComparison(business: Business | null, competitors: Competitor[]): Comparison {
  const ordered = sortCompetitors(competitors)
  const ownByField: Record<CompetitorAnalysisField, string> = {
    positioning: (business?.description ?? '').trim(),
    audience: (business?.targetAudience ?? '').trim(),
    pricing: '',
    strengths: '',
    weaknesses: '',
    channels: [business?.website, business?.socials?.instagram, business?.socials?.linkedin, business?.socials?.facebook]
      .filter((value) => (value ?? '').trim().length > 0)
      .join(' · '),
  }

  const rows: ComparisonRow[] = ANALYSIS_FIELDS.map((field) => {
    const cells: ComparisonCell[] = ordered.map((competitor) => ({
      competitorId: competitor.id,
      name: competitor.name,
      value: (normaliseAnalysis(competitor.analysis)[field.key] ?? '').trim(),
    }))
    return {
      key: field.key,
      label: field.label,
      own: ownByField[field.key],
      cells,
      recorded: cells.filter((cell) => cell.value.length > 0).length,
    }
  })

  const gaps: string[] = []
  for (const row of rows) {
    if (row.recorded > 0 && !row.own) {
      gaps.push(`${row.label}: recorded for ${row.recorded} of ${ordered.length} competitors, nothing on your own profile.`)
    }
  }
  const unanalysed = ordered.filter((competitor) => analysisFilled(normaliseAnalysis(competitor.analysis)) === 0)
  if (unanalysed.length > 0) {
    gaps.push(
      `${unanalysed.length} competitor${unanalysed.length === 1 ? ' has' : 's have'} no analysis yet: ${unanalysed
        .map((competitor) => competitor.name)
        .join(', ')}.`,
    )
  }
  const partial = ordered.filter((competitor) => {
    const filled = analysisFilled(normaliseAnalysis(competitor.analysis))
    return filled > 0 && filled < ANALYSIS_FIELDS.length
  })
  if (partial.length > 0) {
    gaps.push(`${partial.length} competitor${partial.length === 1 ? ' has' : 's have'} a partial analysis.`)
  }
  return { rows, gaps }
}
