import { AUDIT_CATEGORIES, MAX_UPLOAD_BYTES } from './constants'
import type { AuditCategoryKey, Effort, EvidenceSource, Finding, Priority } from './types'

export type FieldErrors = Record<string, string>

export interface ValidationResult {
  valid: boolean
  errors: FieldErrors
}

const isBlank = (value: string | undefined | null): boolean => !value || value.trim().length === 0

const CATEGORY_KEYS = new Set<string>(AUDIT_CATEGORIES.map((c) => c.key))
const PRIORITIES: Priority[] = ['critical', 'high', 'medium', 'low']
const EFFORTS: Effort[] = ['low', 'medium', 'high']
const EVIDENCE: EvidenceSource[] = ['verified', 'client_provided', 'assumption', 'missing']

export interface BusinessInput {
  name: string
  industry: string
  businessType: string
  location: string
  website: string
  description: string
  targetAudience: string
  goals: string
}

export function validateBusiness(input: BusinessInput): ValidationResult {
  const errors: FieldErrors = {}
  if (isBlank(input.name)) errors.name = 'Business name is required.'
  if (isBlank(input.industry)) errors.industry = 'Industry is required.'
  if (isBlank(input.businessType)) errors.businessType = 'Business type is required.'
  if (isBlank(input.description)) errors.description = 'A short business description is required.'
  if (isBlank(input.targetAudience)) errors.targetAudience = 'Target audience is required.'
  if (isBlank(input.goals)) errors.goals = 'At least one business goal is required.'
  if (!isBlank(input.website) && !/^https?:\/\//i.test(input.website)) {
    errors.website = 'Website must start with http:// or https://'
  }
  return { valid: Object.keys(errors).length === 0, errors }
}

export interface ClientInput {
  name: string
  contactEmail: string
  companyName: string
}

export function validateClient(input: ClientInput): ValidationResult {
  const errors: FieldErrors = {}
  if (isBlank(input.name)) errors.name = 'Client name is required.'
  if (isBlank(input.contactEmail)) errors.contactEmail = 'Contact email is required.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contactEmail)) {
    errors.contactEmail = 'Enter a valid email address.'
  }
  if (isBlank(input.companyName)) errors.companyName = 'Company name is required.'
  return { valid: Object.keys(errors).length === 0, errors }
}

export type FindingInput = Pick<
  Finding,
  | 'title'
  | 'category'
  | 'problem'
  | 'evidence'
  | 'evidenceSource'
  | 'impact'
  | 'recommendation'
  | 'priority'
  | 'effort'
  | 'expectedImpact'
  | 'service'
>

export function validateFinding(input: FindingInput): ValidationResult {
  const errors: FieldErrors = {}
  if (isBlank(input.title)) errors.title = 'Finding title is required.'
  if (!CATEGORY_KEYS.has(input.category)) errors.category = 'Choose an audit category.'
  if (isBlank(input.problem)) errors.problem = 'Describe the problem.'
  if (isBlank(input.impact)) errors.impact = 'Explain why it matters to the business.'
  if (isBlank(input.recommendation)) errors.recommendation = 'Add the recommended action.'
  if (isBlank(input.expectedImpact)) errors.expectedImpact = 'Describe the expected impact.'
  if (!PRIORITIES.includes(input.priority)) errors.priority = 'Choose a priority.'
  if (!EFFORTS.includes(input.effort)) errors.effort = 'Choose an effort level.'
  if (input.evidenceSource !== 'missing' && isBlank(input.evidence)) {
    errors.evidence = 'Evidence is required unless the source is marked as missing information.'
  }
  if (input.evidenceSource === 'verified' && isBlank(input.evidence)) {
    errors.evidence = 'Verified findings must cite where the evidence came from.'
  }
  if (!EVIDENCE.includes(input.evidenceSource)) errors.evidenceSource = 'Choose an evidence source.'
  return { valid: Object.keys(errors).length === 0, errors }
}

export interface UploadCheck {
  valid: boolean
  error?: string
}

const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'png', 'jpg', 'jpeg', 'webp', 'txt']

export function validateUpload(file: { name: string; size: number }): UploadCheck {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return { valid: false, error: `Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}.` }
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'File is larger than the 15 MB limit.' }
  }
  if (file.size === 0) {
    return { valid: false, error: 'File is empty.' }
  }
  return { valid: true }
}

/**
 * Validates an AI response before anything is persisted. The provider abstraction
 * returns untyped JSON; nothing from it reaches the database until it passes here.
 */
export interface ValidatedAIFinding {
  title: string
  category: AuditCategoryKey
  problem: string
  evidence: string
  evidenceSource: EvidenceSource
  impact: string
  recommendation: string
  priority: Priority
  effort: Effort
  expectedImpact: string
  service: string
}

export interface AIValidationResult {
  findings: ValidatedAIFinding[]
  rejected: { index: number; reason: string }[]
}

export function validateAIResponse(payload: unknown): AIValidationResult {
  const rejected: { index: number; reason: string }[] = []
  const findings: ValidatedAIFinding[] = []

  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { findings?: unknown }).findings)) {
    return { findings, rejected: [{ index: -1, reason: 'Response is not an object with a findings array.' }] }
  }

  const raw = (payload as { findings: unknown[] }).findings
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      rejected.push({ index, reason: 'Entry is not an object.' })
      return
    }
    const record = item as Record<string, unknown>
    const read = (key: string): string => (typeof record[key] === 'string' ? (record[key] as string).trim() : '')

    const category = read('category')
    if (!CATEGORY_KEYS.has(category)) {
      rejected.push({ index, reason: `Unknown category "${category}".` })
      return
    }
    const priority = read('priority').toLowerCase()
    if (!PRIORITIES.includes(priority as Priority)) {
      rejected.push({ index, reason: `Unknown priority "${priority}".` })
      return
    }
    const effort = read('effort').toLowerCase()
    if (!EFFORTS.includes(effort as Effort)) {
      rejected.push({ index, reason: `Unknown effort "${effort}".` })
      return
    }
    const evidenceSource = read('evidenceSource')
    if (!EVIDENCE.includes(evidenceSource as EvidenceSource)) {
      rejected.push({ index, reason: `Unknown evidence source "${evidenceSource}".` })
      return
    }

    const candidate: ValidatedAIFinding = {
      title: read('title'),
      category: category as AuditCategoryKey,
      problem: read('problem'),
      evidence: read('evidence'),
      evidenceSource: evidenceSource as EvidenceSource,
      impact: read('impact'),
      recommendation: read('recommendation'),
      priority: priority as Priority,
      effort: effort as Effort,
      expectedImpact: read('expectedImpact'),
      service: read('service'),
    }
    const check = validateFinding(candidate)
    if (!check.valid) {
      rejected.push({ index, reason: Object.values(check.errors)[0] ?? 'Invalid finding.' })
      return
    }
    findings.push(candidate)
  })

  return { findings, rejected }
}

/**
 * The same gate, for the findings a site scan returns as records.
 *
 * The scanner writes its findings in the app's own field names, so this is the
 * app's own rule applied to them: a finding with no category, no effort or no
 * page behind it is refused here rather than rendered. A scan stored before the
 * scanner produced records simply has none, and nothing is refused.
 */
export interface ScanFindingInput {
  title?: string
  category?: string
  problem?: string
  impact?: string
  recommendation?: string
  priority?: string
  effort?: string
  expectedImpact?: string
  service?: string
  evidenceSource?: string
  evidence?: { url?: string; accessDate?: string; quote?: string; evidenceType?: string }[]
}

export interface ScanValidationResult {
  findings: ValidatedAIFinding[]
  rejected: { index: number; reason: string }[]
}

export function validateScanFindings(payload: unknown): ScanValidationResult {
  const rejected: { index: number; reason: string }[] = []
  const findings: ValidatedAIFinding[] = []
  if (!Array.isArray(payload)) return { findings, rejected: [{ index: -1, reason: 'Findings are not a list.' }] }

  payload.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      rejected.push({ index, reason: 'Entry is not an object.' })
      return
    }
    const record = entry as ScanFindingInput
    const refs = Array.isArray(record.evidence) ? record.evidence : []
    if (refs.length === 0) {
      rejected.push({ index, reason: 'No page behind it: a finding must cite the page it was argued from.' })
      return
    }
    const missingUrl = refs.some((ref) => !ref.url)
    if (missingUrl) {
      rejected.push({ index, reason: 'An evidence reference has no page URL.' })
      return
    }
    const missingDate = refs.some((ref) => !ref.accessDate)
    if (missingDate) {
      rejected.push({ index, reason: 'An evidence reference has no access date.' })
      return
    }
    const quote = refs.map((ref) => (ref.quote ?? '').trim()).find((value) => value.length > 0) ?? ''

    const candidate: ValidatedAIFinding = {
      title: (record.title ?? '').trim(),
      category: (record.category ?? '') as AuditCategoryKey,
      problem: (record.problem ?? '').trim(),
      evidence: quote,
      evidenceSource: (record.evidenceSource ?? '') as EvidenceSource,
      impact: (record.impact ?? '').trim(),
      recommendation: (record.recommendation ?? '').trim(),
      priority: (record.priority ?? '').toLowerCase() as Priority,
      effort: (record.effort ?? '').toLowerCase() as Effort,
      expectedImpact: (record.expectedImpact ?? '').trim(),
      service: (record.service ?? '').trim(),
    }
    const check = validateFinding(candidate)
    if (!check.valid) {
      rejected.push({ index, reason: Object.values(check.errors)[0] ?? 'Invalid finding.' })
      return
    }
    findings.push(candidate)
  })

  return { findings, rejected }
}
