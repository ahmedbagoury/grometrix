import { AUDIT_CATEGORIES, CATEGORY_MAP, DEFAULT_WEIGHTS, PROFILE_FIELDS } from './constants'
import type {
  AuditCategoryKey,
  Business,
  CategoryScore,
  CriterionAssessment,
  EvidenceSource,
  Finding,
  ScoreSnapshot,
} from './types'

/**
 * How much each evidence source is trusted when computing Assessment Confidence.
 * Documented in docs/SCORING.md.
 */
export const EVIDENCE_QUALITY: Record<EvidenceSource, number> = {
  verified: 1,
  client_provided: 0.6,
  assumption: 0.25,
  missing: 0,
}

/** A category needs at least this share of its criteria assessed to be scored. */
export const MIN_CATEGORY_COVERAGE = 0.5

export function profileCompleteness(business: Business | null | undefined): number {
  if (!business) return 0
  let filled = 0
  for (const field of PROFILE_FIELDS) {
    const value = business[field as keyof Business]
    if (typeof value === 'number') {
      if (value > 0) filled += 1
    } else if (typeof value === 'string' && value.trim().length > 0) {
      filled += 1
    }
  }
  return Math.round((filled / PROFILE_FIELDS.length) * 100)
}

function categoryScore(
  key: AuditCategoryKey,
  assessments: CriterionAssessment[],
  selected: boolean,
  weights: Record<AuditCategoryKey, number>,
): CategoryScore {
  const definition = CATEGORY_MAP[key]
  const total = definition.criteria.length
  const relevant = assessments.filter((a) => a.category === key && a.rating !== null)
  const assessed = relevant.length
  const weight = weights[key] ?? 0

  if (!selected) {
    return { key, label: definition.label, weight, score: null, assessed, total, state: 'not_selected' }
  }
  if (total === 0 || assessed / total < MIN_CATEGORY_COVERAGE) {
    return { key, label: definition.label, weight, score: null, assessed, total, state: 'insufficient_data' }
  }
  const sum = relevant.reduce((acc, a) => acc + (a.rating ?? 0), 0)
  // Unassessed criteria leave both the numerator and the denominator.
  const score = Math.round((sum / (assessed * 4)) * 100)
  return { key, label: definition.label, weight, score, assessed, total, state: 'scored' }
}

export interface ScoreInput {
  business?: Business | null
  categories: AuditCategoryKey[]
  assessments: CriterionAssessment[]
  findings: Finding[]
  weights?: Partial<Record<AuditCategoryKey, number>>
  now?: string
}

/**
 * Computes the three independent indicators from structured criteria only.
 *
 * - Business Health Score: weighted average of category scores, weights renormalised
 *   over the categories that actually have enough evidence. Null when nothing qualifies.
 * - Data Coverage: 60% share of selected criteria that carry an assessment, plus
 *   40% business profile completeness.
 * - Assessment Confidence: 40% criteria coverage plus 60% mean evidence quality of the
 *   findings on this version. No findings means no evidence, so confidence stays low.
 *
 * Missing data is never counted as a pass or a fail: unassessed criteria leave the
 * numerator and the denominator of the score, and they reduce coverage instead.
 */
export function computeScores(input: ScoreInput): ScoreSnapshot {
  const weights: Record<AuditCategoryKey, number> = { ...DEFAULT_WEIGHTS, ...(input.weights ?? {}) }
  const selected = input.categories
  const categories = AUDIT_CATEGORIES.map((definition) =>
    categoryScore(definition.key, input.assessments, selected.includes(definition.key), weights),
  )

  const scored = categories.filter((c) => c.state === 'scored' && c.score !== null)
  const totalWeight = scored.reduce((acc, c) => acc + Math.max(c.weight, 0), 0)
  const healthScore =
    scored.length > 0 && totalWeight > 0
      ? Math.round(scored.reduce((acc, c) => acc + (c.score ?? 0) * Math.max(c.weight, 0), 0) / totalWeight)
      : null

  const selectedCriteria = categories
    .filter((c) => c.state !== 'not_selected')
    .reduce((acc, c) => acc + c.total, 0)
  const assessedCriteria = categories
    .filter((c) => c.state !== 'not_selected')
    .reduce((acc, c) => acc + c.assessed, 0)
  const criteriaCoverage = selectedCriteria === 0 ? 0 : assessedCriteria / selectedCriteria
  const completeness = profileCompleteness(input.business)

  const coverage = Math.round((criteriaCoverage * 0.6 + (completeness / 100) * 0.4) * 100)

  const evidenceMix: Record<EvidenceSource, number> = {
    verified: 0,
    client_provided: 0,
    assumption: 0,
    missing: 0,
  }
  for (const finding of input.findings) evidenceMix[finding.evidenceSource] += 1
  const findingsCount = input.findings.length
  const evidenceFactor =
    findingsCount === 0
      ? 0
      : input.findings.reduce((acc, f) => acc + EVIDENCE_QUALITY[f.evidenceSource], 0) / findingsCount

  const confidence = Math.round(Math.min(1, criteriaCoverage * 0.4 + evidenceFactor * 0.6) * 100)

  return {
    healthScore,
    coverage,
    confidence,
    categories,
    assessedCriteria,
    totalCriteria: selectedCriteria,
    findingsCount,
    evidenceMix,
    profileCompleteness: completeness,
    computedAt: input.now ?? new Date().toISOString(),
  }
}

export interface ScoreBand {
  label: string
  tone: 'critical' | 'warning' | 'neutral' | 'success'
}

export function scoreBand(score: number | null): ScoreBand {
  if (score === null) return { label: 'Not scored', tone: 'neutral' }
  if (score >= 75) return { label: 'Strong', tone: 'success' }
  if (score >= 60) return { label: 'Solid', tone: 'neutral' }
  if (score >= 40) return { label: 'Needs work', tone: 'warning' }
  return { label: 'At risk', tone: 'critical' }
}

export function coverageBand(coverage: number): ScoreBand {
  if (coverage >= 80) return { label: 'Good coverage', tone: 'success' }
  if (coverage >= 50) return { label: 'Partial coverage', tone: 'warning' }
  return { label: 'Low coverage', tone: 'critical' }
}

export function confidenceBand(confidence: number): ScoreBand {
  if (confidence >= 70) return { label: 'High confidence', tone: 'success' }
  if (confidence >= 45) return { label: 'Moderate confidence', tone: 'warning' }
  return { label: 'Low confidence', tone: 'critical' }
}

export function scoreDelta(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null
  return current - previous
}
