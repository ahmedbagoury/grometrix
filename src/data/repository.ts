import type {
  ActionItem,
  ActivityEntry,
  AppUser,
  Audit,
  AuditCategoryKey,
  AuditStatus,
  AuditVersion,
  Business,
  BusinessDocument,
  Client,
  Comment,
  CommentEntity,
  Competitor,
  CompetitorAnalysis,
  CompetitorSocials,
  ConsultantNote,
  CriterionAssessment,
  DocumentCategory,
  Finding,
  FindingStatus,
  Rating,
  ReportFormat,
  ReportRecord,
  ReportType,
  ScoreSnapshot,
  WorkspaceMetrics,
} from '@/domain/types'
import type { SharedScan, SiteScan, SiteScanWrite } from '@/domain/scan'

export type ClientWrite = Pick<Client, 'name' | 'contactEmail' | 'contactPhone' | 'companyName' | 'status'>

export type BusinessWrite = Omit<Business, 'id' | 'createdAt' | 'updatedAt'>

export interface AuditWrite {
  businessId: string
  title: string
  categories: AuditCategoryKey[]
  summary: string
}

export type FindingWrite = Pick<
  Finding,
  | 'title'
  | 'category'
  | 'problem'
  | 'evidence'
  | 'evidenceSource'
  | 'evidenceReference'
  | 'impact'
  | 'recommendation'
  | 'priority'
  | 'effort'
  | 'expectedImpact'
  | 'service'
>

export interface ActionItemWrite {
  businessId: string
  auditId: string | null
  findingId: string | null
  title: string
  description: string
  priority: ActionItem['priority']
  effort: ActionItem['effort']
  expectedImpact: string
  owner: string
  dueDate: string
  horizon: ActionItem['horizon']
  status: ActionItem['status']
  accepted: boolean | null
}

export interface CompetitorWrite {
  businessId: string
  name: string
  website: string
  socials: CompetitorSocials
  relationship: Competitor['relationship']
  notes: string
  approximate: boolean
}

export interface CompetitorAnalysisWrite {
  analysis: CompetitorAnalysis
}

export interface DocumentWrite {
  businessId: string
  category: DocumentCategory
  note: string
  file: File
  /** Text pulled out of the file in the browser before upload. */
  extractedText?: string
  extractionStatus?: BusinessDocument['extractionStatus']
  extractionNote?: string
}

export interface CommentWrite {
  entityType: CommentEntity
  entityId: string
  businessId: string
  body: string
}

export interface NoteWrite {
  auditId: string
  findingId: string | null
  businessId: string
  body: string
}

export interface AssessmentWrite {
  auditId: string
  versionId: string
  category: AuditCategoryKey
  criterionKey: string
  rating: Rating | null
  note: string
}

export interface AuditVersionDraft {
  auditId: string
  note: string
}

/**
 * Every screen talks to this interface, never to Supabase or localStorage directly.
 * Two implementations exist: the local demo adapter and the Supabase adapter.
 */
export interface Repository {
  readonly mode: 'demo' | 'supabase'
  readonly currentUser: AppUser

  listClients(): Promise<Client[]>
  getClient(id: string): Promise<Client | null>
  createClient(input: ClientWrite): Promise<Client>
  updateClient(id: string, patch: Partial<ClientWrite>): Promise<Client>
  deleteClient(id: string): Promise<void>

  listBusinesses(): Promise<Business[]>
  getBusiness(id: string): Promise<Business | null>
  createBusiness(input: BusinessWrite): Promise<Business>
  updateBusiness(id: string, patch: Partial<BusinessWrite>): Promise<Business>

  listCompetitors(businessId: string): Promise<Competitor[]>
  createCompetitor(input: CompetitorWrite): Promise<Competitor>
  updateCompetitor(id: string, patch: Partial<CompetitorWrite>): Promise<Competitor>
  setCompetitorAnalysis(id: string, analysis: CompetitorAnalysis): Promise<Competitor>
  deleteCompetitor(id: string): Promise<void>

  listDocuments(businessId: string): Promise<BusinessDocument[]>
  uploadDocument(input: DocumentWrite): Promise<BusinessDocument>
  deleteDocument(id: string): Promise<void>
  setDocumentExtraction(
    id: string,
    extraction: { extractedText: string; status: BusinessDocument['extractionStatus']; note: string },
  ): Promise<BusinessDocument>
  documentUrl(document: BusinessDocument): Promise<string | null>

  /** Site scans: the one-input flow. A scan is the record of one report. */
  listScans(limit?: number): Promise<SiteScan[]>
  getScan(id: string): Promise<SiteScan | null>
  createScan(input: SiteScanWrite): Promise<SiteScan>
  deleteScan(id: string): Promise<void>
  /** The token is minted by the database, never in the browser. */
  shareScan(id: string): Promise<string>
  revokeScanShare(id: string): Promise<void>
  /** Public read behind a share link: one row, by exact slug, or null. */
  getSharedScan(slug: string): Promise<SharedScan | null>

  listAudits(): Promise<Audit[]>
  listAuditsByBusiness(businessId: string): Promise<Audit[]>
  getAudit(id: string): Promise<Audit | null>
  createAudit(input: AuditWrite): Promise<Audit>
  updateAudit(id: string, patch: Partial<Pick<Audit, 'title' | 'categories' | 'summary' | 'status'>>): Promise<Audit>
  setAuditStatus(id: string, status: AuditStatus): Promise<Audit>
  publishAudit(id: string): Promise<Audit>
  createAuditVersion(input: AuditVersionDraft): Promise<AuditVersion>

  listVersions(auditId: string): Promise<AuditVersion[]>
  getVersion(id: string): Promise<AuditVersion | null>

  listAssessments(versionId: string): Promise<CriterionAssessment[]>
  setAssessment(input: AssessmentWrite): Promise<CriterionAssessment>
  recomputeVersionScores(versionId: string): Promise<ScoreSnapshot>

  listFindings(versionId: string): Promise<Finding[]>
  listFindingsByAudit(auditId: string): Promise<Finding[]>
  getFinding(id: string): Promise<Finding | null>
  createFinding(auditId: string, versionId: string, input: FindingWrite): Promise<Finding>
  updateFinding(id: string, patch: Partial<FindingWrite>): Promise<Finding>
  setFindingStatus(id: string, status: FindingStatus): Promise<Finding>
  deleteFinding(id: string): Promise<void>

  listActionItems(businessId?: string): Promise<ActionItem[]>
  createActionItem(input: ActionItemWrite): Promise<ActionItem>
  updateActionItem(id: string, patch: Partial<ActionItemWrite>): Promise<ActionItem>
  deleteActionItem(id: string): Promise<void>

  listComments(entityType: CommentEntity, entityId: string): Promise<Comment[]>
  createComment(input: CommentWrite): Promise<Comment>

  listNotes(auditId: string): Promise<ConsultantNote[]>
  createNote(input: NoteWrite): Promise<ConsultantNote>
  deleteNote(id: string): Promise<void>

  listReports(businessId?: string): Promise<ReportRecord[]>
  recordReport(input: {
    businessId: string
    auditId: string
    versionId: string
    type: ReportType
    format: ReportFormat
  }): Promise<ReportRecord>

  listActivity(limit?: number): Promise<ActivityEntry[]>
  logActivity(input: {
    action: string
    entityType: string
    entityId: string
    summary: string
    clientId: string | null
  }): Promise<void>

  metrics(): Promise<WorkspaceMetrics>

  resetDemoData?(): Promise<void>
}

export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly code: 'forbidden' | 'not_found' | 'invalid' | 'unavailable',
  ) {
    super(message)
    this.name = 'RepositoryError'
  }
}
