import { createClient, type SupabaseClient } from '@supabase/supabase-js'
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
  ConsultantNote,
  CriterionAssessment,
  DocumentCategory,
  Finding,
  FindingStatus,
  ReportRecord,
  WorkspaceMetrics,
} from '@/domain/types'
import type { ScanReport, SiteScan, SiteScanWrite } from '@/domain/scan'
import {
  RepositoryError,
  type ActionItemWrite,
  type AssessmentWrite,
  type AuditVersionDraft,
  type AuditWrite,
  type BusinessWrite,
  type ClientWrite,
  type CommentWrite,
  type DocumentWrite,
  type FindingWrite,
  type NoteWrite,
  type Repository,
} from './repository'

/**
 * Supabase adapter. Row Level Security in supabase/migrations is the security
 * boundary: this adapter never filters by hand to protect data, it relies on the
 * policies, and the anon key it uses is public by design.
 *
 * Status: written against the schema in supabase/migrations and type-checked, but
 * NOT yet exercised against a live project, because no Supabase project exists for
 * this account yet. Do not treat it as verified until the acceptance test in
 * docs/ACCEPTANCE.md has been run against a real project.
 */

const STORAGE_BUCKET = 'business-documents'

type Row = Record<string, unknown>

const str = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)
const num = (value: unknown, fallback = 0): number => (typeof value === 'number' ? value : fallback)
const nullableStr = (value: unknown): string | null => (typeof value === 'string' ? value : null)


function toSiteScan(row: Row): SiteScan {
  return {
    id: str(row.id),
    url: str(row.url),
    businessId: nullableStr(row.business_id),
    businessName: str(row.business_name),
    report: (row.report as ScanReport) ?? ({} as ScanReport),
    createdBy: str(row.created_by),
    createdAt: str(row.created_at),
    shareSlug: nullableStr(row.share_slug),
    revokedAt: nullableStr(row.revoked_at),
  }
}

function toClient(row: Row): Client {
  return {
    id: str(row.id),
    name: str(row.name),
    contactEmail: str(row.contact_email),
    contactPhone: str(row.contact_phone),
    companyName: str(row.company_name),
    status: (str(row.status, 'active') as Client['status']) ?? 'active',
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  }
}

function toBusiness(row: Row): Business {
  const socials = (row.socials ?? {}) as Row
  return {
    id: str(row.id),
    clientId: str(row.client_id),
    name: str(row.name),
    industry: str(row.industry),
    businessType: str(row.business_type),
    businessModel: str(row.business_model),
    companySize: str(row.company_size),
    location: str(row.location),
    website: str(row.website),
    storeUrl: str(row.store_url),
    landingPages: str(row.landing_pages),
    socials: {
      linkedin: str(socials.linkedin),
      instagram: str(socials.instagram),
      facebook: str(socials.facebook),
      x: str(socials.x),
      other: str(socials.other),
    },
    description: str(row.description),
    productsServices: str(row.products_services),
    targetAudience: str(row.target_audience),
    competitorCountEstimate: num(row.competitor_count_estimate),
    goals: str(row.goals),
    stage: (str(row.stage) as Business['stage']) || '',
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  }
}

function toDocument(row: Row): BusinessDocument {
  return {
    id: str(row.id),
    businessId: str(row.business_id),
    clientId: str(row.client_id),
    filename: str(row.filename),
    mimeType: str(row.mime_type),
    byteSize: num(row.byte_size),
    category: str(row.category, 'other') as DocumentCategory,
    storagePath: str(row.storage_path),
    note: str(row.note),
    extractedText: str(row.extracted_text),
    extractionStatus: (str(row.extraction_status, 'none') as BusinessDocument['extractionStatus']) ?? 'none',
    extractionNote: str(row.extraction_note),
    uploadedBy: str(row.uploaded_by),
    createdAt: str(row.created_at),
  }
}

function toCompetitor(row: Row): Competitor {
  const socials = (row.socials ?? {}) as Row
  const analysis = (row.analysis ?? {}) as Row
  return {
    id: str(row.id),
    businessId: str(row.business_id),
    clientId: str(row.client_id),
    name: str(row.name),
    website: str(row.website),
    socials: {
      instagram: str(socials.instagram),
      facebook: str(socials.facebook),
      linkedin: str(socials.linkedin),
      x: str(socials.x),
      tiktok: str(socials.tiktok),
      other: str(socials.other),
    },
    relationship: (str(row.relationship, 'direct') as Competitor['relationship']) ?? 'direct',
    notes: str(row.notes),
    analysis: {
      positioning: str(analysis.positioning),
      audience: str(analysis.audience),
      pricing: str(analysis.pricing),
      strengths: str(analysis.strengths),
      weaknesses: str(analysis.weaknesses),
      channels: str(analysis.channels),
      source: analysis.source === 'ai' ? 'ai' : analysis.source === 'manual' ? 'manual' : '',
      updatedAt: str(analysis.updatedAt),
    },
    approximate: row.approximate === true,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  }
}

function toAudit(row: Row): Audit {
  return {
    id: str(row.id),
    businessId: str(row.business_id),
    clientId: str(row.client_id),
    title: str(row.title),
    status: str(row.status, 'draft') as AuditStatus,
    categories: (Array.isArray(row.categories) ? row.categories : []) as AuditCategoryKey[],
    currentVersionId: nullableStr(row.current_version_id),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
    publishedAt: nullableStr(row.published_at),
    summary: str(row.summary),
  }
}

function toVersion(row: Row): AuditVersion {
  return {
    id: str(row.id),
    auditId: str(row.audit_id),
    businessId: str(row.business_id),
    version: num(row.version, 1),
    createdAt: str(row.created_at),
    createdBy: str(row.created_by),
    note: str(row.note),
    publishedAt: nullableStr(row.published_at),
    scores: (row.scores ?? {
      healthScore: null,
      coverage: 0,
      confidence: 0,
      categories: [],
      assessedCriteria: 0,
      totalCriteria: 0,
      findingsCount: 0,
      evidenceMix: { verified: 0, client_provided: 0, assumption: 0, missing: 0 },
      profileCompleteness: 0,
      computedAt: str(row.created_at),
    }) as AuditVersion['scores'],
  }
}

function toAssessment(row: Row): CriterionAssessment {
  const rating = row.rating
  return {
    id: str(row.id),
    auditId: str(row.audit_id),
    versionId: str(row.version_id),
    category: str(row.category) as AuditCategoryKey,
    criterionKey: str(row.criterion_key),
    rating: typeof rating === 'number' ? (rating as CriterionAssessment['rating']) : null,
    note: str(row.note),
    updatedAt: str(row.updated_at),
  }
}

function toFinding(row: Row): Finding {
  return {
    id: str(row.id),
    auditId: str(row.audit_id),
    versionId: str(row.version_id),
    businessId: str(row.business_id),
    category: str(row.category) as AuditCategoryKey,
    title: str(row.title),
    problem: str(row.problem),
    evidence: str(row.evidence),
    evidenceSource: str(row.evidence_source, 'missing') as Finding['evidenceSource'],
    evidenceReference: str(row.evidence_reference),
    impact: str(row.impact),
    recommendation: str(row.recommendation),
    priority: str(row.priority, 'medium') as Finding['priority'],
    effort: str(row.effort, 'medium') as Finding['effort'],
    expectedImpact: str(row.expected_impact),
    service: str(row.service),
    status: str(row.status, 'ai_generated') as FindingStatus,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  }
}

function toActionItem(row: Row): ActionItem {
  const accepted = row.accepted
  return {
    id: str(row.id),
    businessId: str(row.business_id),
    auditId: nullableStr(row.audit_id),
    findingId: nullableStr(row.finding_id),
    title: str(row.title),
    description: str(row.description),
    priority: str(row.priority, 'medium') as ActionItem['priority'],
    effort: str(row.effort, 'medium') as ActionItem['effort'],
    expectedImpact: str(row.expected_impact),
    owner: str(row.owner),
    dueDate: str(row.due_date),
    status: str(row.status, 'not_started') as ActionItem['status'],
    horizon: (num(row.horizon, 30) as ActionItem['horizon']) ?? 30,
    accepted: typeof accepted === 'boolean' ? accepted : null,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  }
}

function toComment(row: Row): Comment {
  return {
    id: str(row.id),
    entityType: str(row.entity_type, 'finding') as CommentEntity,
    entityId: str(row.entity_id),
    businessId: str(row.business_id),
    authorId: str(row.author_id),
    authorName: str(row.author_name),
    authorRole: str(row.author_role, 'client') as Comment['authorRole'],
    body: str(row.body),
    createdAt: str(row.created_at),
  }
}

function toNote(row: Row): ConsultantNote {
  return {
    id: str(row.id),
    auditId: str(row.audit_id),
    findingId: nullableStr(row.finding_id),
    businessId: str(row.business_id),
    authorId: str(row.author_id),
    body: str(row.body),
    createdAt: str(row.created_at),
  }
}

function toReport(row: Row): ReportRecord {
  return {
    id: str(row.id),
    businessId: str(row.business_id),
    auditId: str(row.audit_id),
    versionId: str(row.version_id),
    type: str(row.type, 'executive_summary') as ReportRecord['type'],
    format: str(row.format, 'pdf') as ReportRecord['format'],
    generatedBy: str(row.generated_by),
    createdAt: str(row.created_at),
  }
}

function toActivity(row: Row): ActivityEntry {
  return {
    id: str(row.id),
    actorId: str(row.actor_id),
    actorName: str(row.actor_name),
    actorRole: str(row.actor_role, 'client') as ActivityEntry['actorRole'],
    action: str(row.action),
    entityType: str(row.entity_type),
    entityId: str(row.entity_id),
    summary: str(row.summary),
    clientId: nullableStr(row.client_id),
    createdAt: str(row.created_at),
  }
}

export function createSupabaseClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
}

export function createSupabaseRepository(client: SupabaseClient, currentUser: AppUser): Repository {
  const table = <T>(rows: Row[] | null, mapper: (row: Row) => T): T[] => (rows ?? []).map(mapper)

  async function run<T>(promise: PromiseLike<{ data: unknown; error: { message: string } | null }>, mapper: (data: unknown) => T): Promise<T> {
    const { data, error } = await promise
    if (error) throw new RepositoryError(error.message, 'unavailable')
    return mapper(data)
  }

  const repository: Repository = {
    mode: 'supabase',
    currentUser,

    async listClients() {
      const result = await client.from('clients').select('*').order('created_at', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toClient)
    },

    async getClient(id) {
      const result = await client.from('clients').select('*').eq('id', id).maybeSingle()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return result.data ? toClient(result.data as Row) : null
    },

    async createClient(input: ClientWrite) {
      const result = await client
        .from('clients')
        .insert({
          name: input.name,
          contact_email: input.contactEmail,
          contact_phone: input.contactPhone,
          company_name: input.companyName,
          status: input.status,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toClient(result.data as Row)
    },

    async updateClient(id, patch) {
      const result = await client
        .from('clients')
        .update({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.contactEmail !== undefined ? { contact_email: patch.contactEmail } : {}),
          ...(patch.contactPhone !== undefined ? { contact_phone: patch.contactPhone } : {}),
          ...(patch.companyName !== undefined ? { company_name: patch.companyName } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toClient(result.data as Row)
    },

    async deleteClient(id) {
      const result = await client.from('clients').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async listBusinesses() {
      const result = await client.from('businesses').select('*').order('created_at', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toBusiness)
    },

    async getBusiness(id) {
      const result = await client.from('businesses').select('*').eq('id', id).maybeSingle()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return result.data ? toBusiness(result.data as Row) : null
    },

    async createBusiness(input: BusinessWrite) {
      const result = await client
        .from('businesses')
        .insert({
          client_id: input.clientId,
          name: input.name,
          industry: input.industry,
          business_type: input.businessType,
          business_model: input.businessModel,
          company_size: input.companySize,
          location: input.location,
          website: input.website,
          store_url: input.storeUrl,
          landing_pages: input.landingPages,
          socials: input.socials,
          description: input.description,
          products_services: input.productsServices,
          target_audience: input.targetAudience,
          competitor_count_estimate: input.competitorCountEstimate,
          goals: input.goals,
          stage: input.stage || null,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toBusiness(result.data as Row)
    },

    async updateBusiness(id, patch) {
      const result = await client
        .from('businesses')
        .update({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.industry !== undefined ? { industry: patch.industry } : {}),
          ...(patch.businessType !== undefined ? { business_type: patch.businessType } : {}),
          ...(patch.businessModel !== undefined ? { business_model: patch.businessModel } : {}),
          ...(patch.companySize !== undefined ? { company_size: patch.companySize } : {}),
          ...(patch.location !== undefined ? { location: patch.location } : {}),
          ...(patch.website !== undefined ? { website: patch.website } : {}),
          ...(patch.storeUrl !== undefined ? { store_url: patch.storeUrl } : {}),
          ...(patch.landingPages !== undefined ? { landing_pages: patch.landingPages } : {}),
          ...(patch.socials !== undefined ? { socials: patch.socials } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.productsServices !== undefined ? { products_services: patch.productsServices } : {}),
          ...(patch.targetAudience !== undefined ? { target_audience: patch.targetAudience } : {}),
          ...(patch.competitorCountEstimate !== undefined
            ? { competitor_count_estimate: patch.competitorCountEstimate }
            : {}),
          ...(patch.goals !== undefined ? { goals: patch.goals } : {}),
          ...(patch.stage !== undefined ? { stage: patch.stage || null } : {}),
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toBusiness(result.data as Row)
    },

    async listCompetitors(businessId) {
      const result = await client
        .from('competitors')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: true })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toCompetitor)
    },

    async createCompetitor(input) {
      const business = await repository.getBusiness(input.businessId)
      if (!business) throw new RepositoryError('Business not found.', 'not_found')
      const result = await client
        .from('competitors')
        .insert({
          business_id: business.id,
          client_id: business.clientId,
          name: input.name,
          website: input.website,
          socials: input.socials,
          relationship: input.relationship,
          notes: input.notes,
          approximate: input.approximate,
          analysis: {},
          created_by: currentUser.id,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toCompetitor(result.data as Row)
    },

    async updateCompetitor(id, patch) {
      const result = await client
        .from('competitors')
        .update({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.website !== undefined ? { website: patch.website } : {}),
          ...(patch.socials !== undefined ? { socials: patch.socials } : {}),
          ...(patch.relationship !== undefined ? { relationship: patch.relationship } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          ...(patch.approximate !== undefined ? { approximate: patch.approximate } : {}),
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toCompetitor(result.data as Row)
    },

    async setCompetitorAnalysis(id, analysis) {
      const result = await client
        .from('competitors')
        .update({ analysis })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toCompetitor(result.data as Row)
    },

    async deleteCompetitor(id) {
      const result = await client.from('competitors').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async listDocuments(businessId) {
      const result = await client
        .from('uploaded_documents')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toDocument)
    },

    async uploadDocument(input: DocumentWrite) {
      const business = await repository.getBusiness(input.businessId)
      if (!business) throw new RepositoryError('Business not found.', 'not_found')
      const path = `${business.clientId}/${business.id}/${Date.now()}-${input.file.name}`
      const upload = await client.storage.from(STORAGE_BUCKET).upload(path, input.file, { upsert: false })
      if (upload.error) throw new RepositoryError(upload.error.message, 'unavailable')
      const result = await client
        .from('uploaded_documents')
        .insert({
          business_id: business.id,
          client_id: business.clientId,
          filename: input.file.name,
          mime_type: input.file.type || 'application/octet-stream',
          byte_size: input.file.size,
          category: input.category,
          storage_path: path,
          note: input.note,
          extracted_text: input.extractedText ?? '',
          extraction_status: input.extractionStatus ?? 'none',
          extraction_note: input.extractionNote ?? '',
          uploaded_by: currentUser.id,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toDocument(result.data as Row)
    },

    async deleteDocument(id) {
      const existing = await client.from('uploaded_documents').select('*').eq('id', id).maybeSingle()
      if (existing.error) throw new RepositoryError(existing.error.message, 'unavailable')
      if (existing.data) {
        const path = str((existing.data as Row).storage_path)
        if (path) await client.storage.from(STORAGE_BUCKET).remove([path])
      }
      const result = await client.from('uploaded_documents').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async setDocumentExtraction(id, extraction) {
      const result = await client
        .from('uploaded_documents')
        .update({
          extracted_text: extraction.extractedText,
          extraction_status: extraction.status,
          extraction_note: extraction.note,
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toDocument(result.data as Row)
    },

    async documentUrl(document) {
      const signed = await client.storage.from(STORAGE_BUCKET).createSignedUrl(document.storagePath, 60 * 10)
      if (signed.error) return null
      return signed.data?.signedUrl ?? null
    },

    async listScans(limit = 50) {
      const result = await client
        .from('site_scans')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toSiteScan)
    },

    async getScan(id) {
      const result = await client.from('site_scans').select('*').eq('id', id).maybeSingle()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return result.data ? toSiteScan(result.data as Row) : null
    },

    async createScan(input: SiteScanWrite) {
      const payload = {
        url: input.url,
        business_id: input.businessId,
        business_name: input.businessName,
        report: input.report,
      }
      const result = await client.from('site_scans').insert(payload).select('*').single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      const scan = toSiteScan(result.data as Row)
      // A reading that did not arrive is retried in the background, so the client
      // link never changes and the page can say the reading is still coming.
      if (input.report.model?.mode === 'pending' || input.report.model?.mode === 'failed') {
        await client.from('reading_queue').insert({ scan_id: scan.id, url: input.url })
      }
      return scan
    },

    async deleteScan(id) {
      const result = await client.from('site_scans').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async shareScan(id) {
      // The slug and its 128-bit token are generated inside the database, so a
      // link cannot be guessed from the company name alone.
      const result = await client.rpc('create_scan_share', { scan_id: id })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      const slug = typeof result.data === 'string' ? result.data : ''
      if (!slug) throw new RepositoryError('The link was not created.', 'unavailable')
      return slug
    },

    async revokeScanShare(id) {
      const result = await client
        .from('site_scans')
        .update({ revoked_at: new Date().toISOString(), share_slug: null })
        .eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async getSharedScan(slug) {
      const result = await client.rpc('get_shared_scan', { scan_slug: slug })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      const row = Array.isArray(result.data) ? (result.data[0] as Row | undefined) : undefined
      if (!row) return null
      return {
        url: str(row.url),
        businessName: str(row.business_name),
        report: (row.report as ScanReport) ?? ({} as ScanReport),
        createdAt: str(row.created_at),
      }
    },

    async listAudits() {
      const result = await client.from('audits').select('*').order('updated_at', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toAudit)
    },

    async listAuditsByBusiness(businessId) {
      const result = await client
        .from('audits')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toAudit)
    },

    async getAudit(id) {
      const result = await client.from('audits').select('*').eq('id', id).maybeSingle()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return result.data ? toAudit(result.data as Row) : null
    },

    async createAudit(input: AuditWrite) {
      const business = await repository.getBusiness(input.businessId)
      if (!business) throw new RepositoryError('Business not found.', 'not_found')
      const audit = await client
        .from('audits')
        .insert({
          business_id: business.id,
          client_id: business.clientId,
          title: input.title,
          categories: input.categories,
          summary: input.summary,
          status: 'draft',
        })
        .select('*')
        .single()
      if (audit.error) throw new RepositoryError(audit.error.message, 'unavailable')
      const created = toAudit(audit.data as Row)
      const version = await client
        .from('audit_versions')
        .insert({ audit_id: created.id, business_id: created.businessId, version: 1, created_by: currentUser.id, note: 'Initial version.' })
        .select('*')
        .single()
      if (version.error) throw new RepositoryError(version.error.message, 'unavailable')
      const versionRow = toVersion(version.data as Row)
      const updated = await client
        .from('audits')
        .update({ current_version_id: versionRow.id })
        .eq('id', created.id)
        .select('*')
        .single()
      if (updated.error) throw new RepositoryError(updated.error.message, 'unavailable')
      return toAudit(updated.data as Row)
    },

    async updateAudit(id, patch) {
      const result = await client
        .from('audits')
        .update({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.categories !== undefined ? { categories: patch.categories } : {}),
          ...(patch.summary !== undefined ? { summary: patch.summary } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toAudit(result.data as Row)
    },

    async setAuditStatus(id, status) {
      return repository.updateAudit(id, { status })
    },

    async publishAudit(id) {
      // Publishing rules are enforced in the database function publish_audit(uuid),
      // which checks for assessments and approved findings before flipping statuses.
      const result = await client.rpc('publish_audit', { p_audit_id: id })
      if (result.error) throw new RepositoryError(result.error.message, 'invalid')
      const audit = await repository.getAudit(id)
      if (!audit) throw new RepositoryError('Audit not found after publishing.', 'not_found')
      return audit
    },

    async createAuditVersion(input: AuditVersionDraft) {
      const result = await client.rpc('create_audit_version', { p_audit_id: input.auditId, p_note: input.note })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      const row = (Array.isArray(result.data) ? result.data[0] : result.data) as Row
      return toVersion(row)
    },

    async listVersions(auditId) {
      const result = await client
        .from('audit_versions')
        .select('*')
        .eq('audit_id', auditId)
        .order('version', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toVersion)
    },

    async getVersion(id) {
      const result = await client.from('audit_versions').select('*').eq('id', id).maybeSingle()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return result.data ? toVersion(result.data as Row) : null
    },

    async listAssessments(versionId) {
      const result = await client.from('criterion_assessments').select('*').eq('version_id', versionId)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toAssessment)
    },

    async setAssessment(input: AssessmentWrite) {
      const result = await client
        .from('criterion_assessments')
        .upsert(
          {
            audit_id: input.auditId,
            version_id: input.versionId,
            category: input.category,
            criterion_key: input.criterionKey,
            rating: input.rating,
            note: input.note,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'version_id,criterion_key' },
        )
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toAssessment(result.data as Row)
    },

    async recomputeVersionScores(versionId) {
      const result = await client.rpc('recompute_version_scores', { p_version_id: versionId })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      const version = await repository.getVersion(versionId)
      return version?.scores as AuditVersion['scores']
    },

    async listFindings(versionId) {
      const result = await client
        .from('audit_findings')
        .select('*')
        .eq('version_id', versionId)
        .order('created_at', { ascending: true })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toFinding)
    },

    async listFindingsByAudit(auditId) {
      const result = await client.from('audit_findings').select('*').eq('audit_id', auditId)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toFinding)
    },

    async getFinding(id) {
      const result = await client.from('audit_findings').select('*').eq('id', id).maybeSingle()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return result.data ? toFinding(result.data as Row) : null
    },

    async createFinding(auditId, versionId, input: FindingWrite) {
      const audit = await repository.getAudit(auditId)
      if (!audit) throw new RepositoryError('Audit not found.', 'not_found')
      const result = await client
        .from('audit_findings')
        .insert({
          audit_id: auditId,
          version_id: versionId,
          business_id: audit.businessId,
          category: input.category,
          title: input.title,
          problem: input.problem,
          evidence: input.evidence,
          evidence_source: input.evidenceSource,
          evidence_reference: input.evidenceReference,
          impact: input.impact,
          recommendation: input.recommendation,
          priority: input.priority,
          effort: input.effort,
          expected_impact: input.expectedImpact,
          service: input.service,
          status: 'ai_generated',
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toFinding(result.data as Row)
    },

    async updateFinding(id, patch) {
      const result = await client
        .from('audit_findings')
        .update({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.category !== undefined ? { category: patch.category } : {}),
          ...(patch.problem !== undefined ? { problem: patch.problem } : {}),
          ...(patch.evidence !== undefined ? { evidence: patch.evidence } : {}),
          ...(patch.evidenceSource !== undefined ? { evidence_source: patch.evidenceSource } : {}),
          ...(patch.evidenceReference !== undefined ? { evidence_reference: patch.evidenceReference } : {}),
          ...(patch.impact !== undefined ? { impact: patch.impact } : {}),
          ...(patch.recommendation !== undefined ? { recommendation: patch.recommendation } : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.effort !== undefined ? { effort: patch.effort } : {}),
          ...(patch.expectedImpact !== undefined ? { expected_impact: patch.expectedImpact } : {}),
          ...(patch.service !== undefined ? { service: patch.service } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toFinding(result.data as Row)
    },

    async setFindingStatus(id, status) {
      const result = await client
        .from('audit_findings')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toFinding(result.data as Row)
    },

    async deleteFinding(id) {
      const result = await client.from('audit_findings').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async listActionItems(businessId) {
      let query = client.from('action_items').select('*').order('due_date', { ascending: true })
      if (businessId) query = query.eq('business_id', businessId)
      const result = await query
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toActionItem)
    },

    async createActionItem(input: ActionItemWrite) {
      const result = await client
        .from('action_items')
        .insert({
          business_id: input.businessId,
          audit_id: input.auditId,
          finding_id: input.findingId,
          title: input.title,
          description: input.description,
          priority: input.priority,
          effort: input.effort,
          expected_impact: input.expectedImpact,
          owner: input.owner,
          due_date: input.dueDate,
          horizon: input.horizon,
          status: input.status,
          accepted: input.accepted,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toActionItem(result.data as Row)
    },

    async updateActionItem(id, patch) {
      const result = await client
        .from('action_items')
        .update({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.effort !== undefined ? { effort: patch.effort } : {}),
          ...(patch.expectedImpact !== undefined ? { expected_impact: patch.expectedImpact } : {}),
          ...(patch.owner !== undefined ? { owner: patch.owner } : {}),
          ...(patch.dueDate !== undefined ? { due_date: patch.dueDate } : {}),
          ...(patch.horizon !== undefined ? { horizon: patch.horizon } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.accepted !== undefined ? { accepted: patch.accepted } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toActionItem(result.data as Row)
    },

    async deleteActionItem(id) {
      const result = await client.from('action_items').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async listComments(entityType: CommentEntity, entityId: string) {
      const result = await client
        .from('comments')
        .select('*')
        .eq('entity_type', entityType)
        .eq('entity_id', entityId)
        .order('created_at', { ascending: true })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toComment)
    },

    async createComment(input: CommentWrite) {
      const result = await client
        .from('comments')
        .insert({
          entity_type: input.entityType,
          entity_id: input.entityId,
          business_id: input.businessId,
          author_id: currentUser.id,
          author_name: currentUser.fullName,
          author_role: currentUser.role,
          body: input.body,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toComment(result.data as Row)
    },

    async listNotes(auditId) {
      const result = await client
        .from('consultant_notes')
        .select('*')
        .eq('audit_id', auditId)
        .order('created_at', { ascending: false })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toNote)
    },

    async createNote(input: NoteWrite) {
      const result = await client
        .from('consultant_notes')
        .insert({
          audit_id: input.auditId,
          finding_id: input.findingId,
          business_id: input.businessId,
          author_id: currentUser.id,
          body: input.body,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toNote(result.data as Row)
    },

    async deleteNote(id) {
      const result = await client.from('consultant_notes').delete().eq('id', id)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async listReports(businessId) {
      let query = client.from('reports').select('*').order('created_at', { ascending: false })
      if (businessId) query = query.eq('business_id', businessId)
      const result = await query
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toReport)
    },

    async recordReport(input) {
      const result = await client
        .from('reports')
        .insert({
          business_id: input.businessId,
          audit_id: input.auditId,
          version_id: input.versionId,
          type: input.type,
          format: input.format,
          generated_by: currentUser.id,
        })
        .select('*')
        .single()
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return toReport(result.data as Row)
    },

    async listActivity(limit = 25) {
      const result = await client
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
      return table(result.data as Row[] | null, toActivity)
    },

    async logActivity(input) {
      const result = await client.from('activity_logs').insert({
        actor_id: currentUser.id,
        actor_name: currentUser.fullName,
        actor_role: currentUser.role,
        action: input.action,
        entity_type: input.entityType,
        entity_id: input.entityId,
        summary: input.summary,
        client_id: input.clientId,
      })
      if (result.error) throw new RepositoryError(result.error.message, 'unavailable')
    },

    async metrics(): Promise<WorkspaceMetrics> {
      const [clients, businesses, audits] = await Promise.all([
        client.from('clients').select('id', { count: 'exact', head: true }),
        client.from('businesses').select('id', { count: 'exact', head: true }),
        client.from('audits').select('id, status'),
      ])
      const auditRows = (audits.data ?? []) as Row[]
      return {
        totalClients: clients.count ?? 0,
        totalBusinesses: businesses.count ?? 0,
        totalAudits: auditRows.length,
        awaitingReview: auditRows.filter((row) => row.status === 'under_review' || row.status === 'analyzing').length,
        publishedAudits: auditRows.filter((row) => row.status === 'published').length,
        activeActionPlans: 0,
      }
    },
  }

  void run
  return repository
}
