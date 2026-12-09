/** Domain model for GROMETRIX Phase 1. */

export type Role = 'admin' | 'client'

export type AuditCategoryKey =
  | 'brand'
  | 'digital_ux'
  | 'marketing'
  | 'sales_growth'
  | 'finance'
  | 'operations'
  | 'market_competitor'

export type AuditStatus = 'draft' | 'analyzing' | 'under_review' | 'published' | 'archived'

export type FindingStatus =
  | 'ai_generated'
  | 'consultant_reviewed'
  | 'approved'
  | 'published'
  | 'client_acknowledged'
  | 'resolved'

/** Where a finding's evidence comes from. Drives assessment confidence. */
export type EvidenceSource = 'verified' | 'client_provided' | 'assumption' | 'missing'

export type Priority = 'critical' | 'high' | 'medium' | 'low'
export type Effort = 'low' | 'medium' | 'high'
export type ActionStatus = 'not_started' | 'in_progress' | 'blocked' | 'done'
export type Horizon = 30 | 60 | 90
export type BusinessStage = 'idea' | 'early' | 'growing' | 'established' | 'scaling'

export type Rating = 0 | 1 | 2 | 3 | 4

export interface AppUser {
  id: string
  email: string
  fullName: string
  role: Role
  /** Set for client users: the client record they own. */
  clientId: string | null
}

export interface Client {
  id: string
  name: string
  contactEmail: string
  contactPhone: string
  companyName: string
  status: 'active' | 'paused' | 'archived'
  createdAt: string
  updatedAt: string
}

export interface SocialLinks {
  linkedin: string
  instagram: string
  facebook: string
  x: string
  other: string
}

export interface Business {
  id: string
  clientId: string
  name: string
  industry: string
  businessType: string
  businessModel: string
  companySize: string
  location: string
  website: string
  storeUrl: string
  landingPages: string
  socials: SocialLinks
  description: string
  productsServices: string
  targetAudience: string
  competitors: string
  goals: string
  stage: BusinessStage | ''
  createdAt: string
  updatedAt: string
}

export type DocumentCategory =
  | 'brand_guidelines'
  | 'company_profile'
  | 'marketing_plan'
  | 'campaign_report'
  | 'sales_report'
  | 'financial'
  | 'product_info'
  | 'other'

export interface BusinessDocument {
  id: string
  businessId: string
  clientId: string
  filename: string
  mimeType: string
  byteSize: number
  category: DocumentCategory
  storagePath: string
  note: string
  uploadedBy: string
  createdAt: string
  /** Demo mode keeps the file in the browser; Supabase mode stores it in a private bucket. */
  demoDataUrl?: string
}

export interface CriterionAssessment {
  id: string
  auditId: string
  versionId: string
  category: AuditCategoryKey
  criterionKey: string
  rating: Rating | null
  note: string
  updatedAt: string
}

export interface Finding {
  id: string
  auditId: string
  versionId: string
  businessId: string
  category: AuditCategoryKey
  title: string
  problem: string
  evidence: string
  evidenceSource: EvidenceSource
  evidenceReference: string
  impact: string
  recommendation: string
  priority: Priority
  effort: Effort
  expectedImpact: string
  service: string
  status: FindingStatus
  createdAt: string
  updatedAt: string
}

export interface CategoryScore {
  key: AuditCategoryKey
  label: string
  weight: number
  score: number | null
  assessed: number
  total: number
  state: 'scored' | 'insufficient_data' | 'not_selected'
}

export interface ScoreSnapshot {
  healthScore: number | null
  coverage: number
  confidence: number
  categories: CategoryScore[]
  assessedCriteria: number
  totalCriteria: number
  findingsCount: number
  evidenceMix: Record<EvidenceSource, number>
  profileCompleteness: number
  computedAt: string
}

export interface AuditVersion {
  id: string
  auditId: string
  businessId: string
  version: number
  createdAt: string
  createdBy: string
  note: string
  /** Null until the version is published; clients only ever see published versions. */
  publishedAt: string | null
  scores: ScoreSnapshot
}

export interface Audit {
  id: string
  businessId: string
  clientId: string
  title: string
  status: AuditStatus
  categories: AuditCategoryKey[]
  currentVersionId: string | null
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  summary: string
}

export interface ActionItem {
  id: string
  businessId: string
  auditId: string | null
  findingId: string | null
  title: string
  description: string
  priority: Priority
  effort: Effort
  expectedImpact: string
  owner: string
  dueDate: string
  status: ActionStatus
  horizon: Horizon
  /** Client decision on the linked recommendation. */
  accepted: boolean | null
  createdAt: string
  updatedAt: string
}

export type CommentEntity = 'finding' | 'audit' | 'business'

export interface Comment {
  id: string
  entityType: CommentEntity
  entityId: string
  businessId: string
  authorId: string
  authorName: string
  authorRole: Role
  body: string
  createdAt: string
}

export interface ConsultantNote {
  id: string
  auditId: string
  findingId: string | null
  businessId: string
  authorId: string
  body: string
  createdAt: string
}

export type ReportType = 'executive_summary' | 'detailed_audit' | 'action_plan'
export type ReportFormat = 'pdf' | 'xlsx'

export interface ReportRecord {
  id: string
  businessId: string
  auditId: string
  versionId: string
  type: ReportType
  format: ReportFormat
  generatedBy: string
  createdAt: string
}

export interface ActivityEntry {
  id: string
  actorId: string
  actorName: string
  actorRole: Role
  action: string
  entityType: string
  entityId: string
  summary: string
  clientId: string | null
  createdAt: string
}

export interface WorkspaceMetrics {
  totalClients: number
  totalBusinesses: number
  totalAudits: number
  awaitingReview: number
  publishedAudits: number
  activeActionPlans: number
}
