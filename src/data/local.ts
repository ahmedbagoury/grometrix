import { computeScores } from '@/domain/scoring'
import type {
  ActionItem,
  ActivityEntry,
  AppUser,
  Audit,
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
  Finding,
  FindingStatus,
  Rating,
  ReportRecord,
  WorkspaceMetrics,
} from '@/domain/types'
import type { SharedScan, SiteScan, SiteScanWrite } from '@/domain/scan'
import {
  DEMO_DB_VERSION,
  DEMO_STORAGE_KEY,
  createDemoDatabase,
  type DemoDatabase,
} from './demoSeed'
import {
  RepositoryError,
  type ActionItemWrite,
  type AssessmentWrite,
  type AuditVersionDraft,
  type AuditWrite,
  type BusinessWrite,
  type ClientWrite,
  type CommentWrite,
  type CompetitorWrite,
  type DocumentWrite,
  type FindingWrite,
  type NoteWrite,
  type Repository,
} from './repository'

const CLIENT_VISIBLE_FINDING_STATUSES: FindingStatus[] = ['published', 'client_acknowledged', 'resolved']
const CLIENT_EDITABLE_AUDIT_STATUSES: AuditStatus[] = ['published']

const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const now = (): string => new Date().toISOString()

function loadDatabase(): DemoDatabase {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDatabase
      if (parsed && parsed.version === DEMO_DB_VERSION && Array.isArray(parsed.clients) && Array.isArray(parsed.competitors)) {
        return parsed
      }
    }
  } catch {
    // Corrupt demo data is replaced with a fresh seed rather than breaking the app.
  }
  const seeded = createDemoDatabase()
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seeded))
  } catch {
    // Storage can be unavailable (private mode); the session still works in memory.
  }
  return seeded
}

function saveDatabase(db: DemoDatabase): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db))
  } catch {
    // Ignore quota errors in demo mode; in-memory state stays correct for the session.
  }
}

/**
 * Local demo adapter. Same interface as the Supabase adapter, backed by localStorage.
 * It enforces the same access rules the RLS policies enforce server side so the demo
 * can be used to test isolation, but it is NOT a security boundary: in demo mode the
 * data lives in the browser and a user can read their own localStorage.
 */
/** Demo-mode scans live here for the life of the tab. */
const demoScans: SiteScan[] = []

export function createLocalRepository(currentUser: AppUser): Repository {
  let db = loadDatabase()

  const persist = () => saveDatabase(db)
  const isAdmin = currentUser.role === 'admin'

  function requireAdmin(): void {
    if (!isAdmin) throw new RepositoryError('Only the consultant can perform this action.', 'forbidden')
  }

  function clientScope(): string | null {
    return isAdmin ? null : currentUser.clientId
  }

  function assertBusinessAccess(business: Business | undefined | null): Business {
    if (!business) throw new RepositoryError('Business not found.', 'not_found')
    if (!isAdmin && business.clientId !== currentUser.clientId) {
      throw new RepositoryError('You do not have access to this business.', 'forbidden')
    }
    return business
  }

  function assertClientAccess(clientId: string): void {
    if (!isAdmin && clientId !== currentUser.clientId) {
      throw new RepositoryError('You do not have access to this client.', 'forbidden')
    }
  }

  function assertAuditAccess(audit: Audit | undefined | null): Audit {
    if (!audit) throw new RepositoryError('Audit not found.', 'not_found')
    if (!isAdmin && audit.clientId !== currentUser.clientId) {
      throw new RepositoryError('You do not have access to this audit.', 'forbidden')
    }
    if (!isAdmin && !CLIENT_EDITABLE_AUDIT_STATUSES.includes(audit.status)) {
      throw new RepositoryError('This audit is not published yet.', 'forbidden')
    }
    return audit
  }

  const log = (entry: {
    action: string
    entityType: string
    entityId: string
    summary: string
    clientId: string | null
  }): void => {
    db.activity.unshift({
      id: newId('log'),
      actorId: currentUser.id,
      actorName: currentUser.fullName,
      actorRole: currentUser.role,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary,
      clientId: entry.clientId,
      createdAt: now(),
    })
    db.activity = db.activity.slice(0, 300)
  }

  function recompute(version: AuditVersion): AuditVersion {
    const audit = db.audits.find((a) => a.id === version.auditId)
    const business = db.businesses.find((b) => b.id === version.businessId) ?? null
    const assessments = db.assessments.filter((a) => a.versionId === version.id)
    const findings = db.findings.filter((f) => f.versionId === version.id)
    const scores = computeScores({
      business,
      categories: audit?.categories ?? [],
      assessments,
      findings,
      now: now(),
    })
    return { ...version, scores }
  }

  function replaceVersion(version: AuditVersion): void {
    db.versions = db.versions.map((v) => (v.id === version.id ? version : v))
  }

  const repository: Repository = {
    mode: 'demo',
    currentUser,

    async listClients(): Promise<Client[]> {
      if (isAdmin) return [...db.clients]
      return db.clients.filter((c) => c.id === currentUser.clientId)
    },

    async getClient(id: string): Promise<Client | null> {
      assertClientAccess(id)
      return db.clients.find((c) => c.id === id) ?? null
    },

    async createClient(input: ClientWrite): Promise<Client> {
      requireAdmin()
      const stamp = now()
      const client: Client = { ...input, id: newId('cli'), createdAt: stamp, updatedAt: stamp }
      db.clients.push(client)
      log({
        action: 'client.created',
        entityType: 'client',
        entityId: client.id,
        summary: `Created client ${client.companyName}.`,
        clientId: client.id,
      })
      persist()
      return client
    },

    async updateClient(id: string, patch: Partial<ClientWrite>): Promise<Client> {
      const existing = db.clients.find((c) => c.id === id)
      if (!existing) throw new RepositoryError('Client not found.', 'not_found')
      if (isAdmin) {
        const updated = { ...existing, ...patch, updatedAt: now() }
        db.clients = db.clients.map((c) => (c.id === id ? updated : c))
        log({
          action: 'client.updated',
          entityType: 'client',
          entityId: id,
          summary: `Updated client ${updated.companyName}.`,
          clientId: id,
        })
        persist()
        return updated
      }
      assertClientAccess(id)
      // Clients may only keep their own contact details current.
      const allowed: Partial<ClientWrite> = {}
      if (patch.contactEmail !== undefined) allowed.contactEmail = patch.contactEmail
      if (patch.contactPhone !== undefined) allowed.contactPhone = patch.contactPhone
      const updated = { ...existing, ...allowed, updatedAt: now() }
      db.clients = db.clients.map((c) => (c.id === id ? updated : c))
      persist()
      return updated
    },

    async deleteClient(id: string): Promise<void> {
      requireAdmin()
      const businessIds = db.businesses.filter((b) => b.clientId === id).map((b) => b.id)
      const auditIds = db.audits.filter((a) => a.clientId === id).map((a) => a.id)
      db.clients = db.clients.filter((c) => c.id !== id)
      db.businesses = db.businesses.filter((b) => b.clientId !== id)
      db.audits = db.audits.filter((a) => a.clientId !== id)
      db.versions = db.versions.filter((v) => !auditIds.includes(v.auditId))
      db.assessments = db.assessments.filter((a) => !auditIds.includes(a.auditId))
      db.findings = db.findings.filter((f) => !auditIds.includes(f.auditId))
      db.actionItems = db.actionItems.filter((a) => !businessIds.includes(a.businessId))
      db.documents = db.documents.filter((d) => d.clientId !== id)
      db.comments = db.comments.filter((c) => !businessIds.includes(c.businessId))
      db.notes = db.notes.filter((n) => !businessIds.includes(n.businessId))
      db.reports = db.reports.filter((r) => !businessIds.includes(r.businessId))
      log({
        action: 'client.deleted',
        entityType: 'client',
        entityId: id,
        summary: 'Deleted a client and all of its records.',
        clientId: null,
      })
      persist()
    },

    async listBusinesses(): Promise<Business[]> {
      const scope = clientScope()
      return scope ? db.businesses.filter((b) => b.clientId === scope) : [...db.businesses]
    },

    async getBusiness(id: string): Promise<Business | null> {
      const business = db.businesses.find((b) => b.id === id)
      if (!business) return null
      assertBusinessAccess(business)
      return business
    },

    async createBusiness(input: BusinessWrite): Promise<Business> {
      requireAdmin()
      const stamp = now()
      const business: Business = { ...input, id: newId('biz'), createdAt: stamp, updatedAt: stamp }
      db.businesses.push(business)
      log({
        action: 'business.created',
        entityType: 'business',
        entityId: business.id,
        summary: `Created business ${business.name}.`,
        clientId: business.clientId,
      })
      persist()
      return business
    },

    async updateBusiness(id: string, patch: Partial<BusinessWrite>): Promise<Business> {
      const existing = db.businesses.find((b) => b.id === id)
      const business = assertBusinessAccess(existing)
      if (!isAdmin && patch.clientId && patch.clientId !== business.clientId) {
        throw new RepositoryError('A business cannot be moved to another client.', 'forbidden')
      }
      const updated: Business = {
        ...business,
        ...patch,
        clientId: business.clientId,
        updatedAt: now(),
      }
      db.businesses = db.businesses.map((b) => (b.id === id ? updated : b))
      log({
        action: 'business.updated',
        entityType: 'business',
        entityId: id,
        summary: `${isAdmin ? 'Updated' : 'Client updated'} business ${updated.name}.`,
        clientId: updated.clientId,
      })
      // Recompute scores of the current version: coverage includes profile completeness.
      const auditIds = db.audits.filter((a) => a.businessId === id).map((a) => a.id)
      db.versions
        .filter((v) => auditIds.includes(v.auditId))
        .forEach((version) => replaceVersion(recompute(version)))
      persist()
      return updated
    },

    async listCompetitors(businessId: string): Promise<Competitor[]> {
      const business = db.businesses.find((b) => b.id === businessId)
      assertBusinessAccess(business)
      return db.competitors
        .filter((c) => c.businessId === businessId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    },

    async createCompetitor(input: CompetitorWrite): Promise<Competitor> {
      requireAdmin()
      const business = db.businesses.find((b) => b.id === input.businessId)
      assertBusinessAccess(business)
      const stamp = now()
      const competitor: Competitor = {
        id: newId('cmp'),
        businessId: input.businessId,
        clientId: business!.clientId,
        name: input.name,
        website: input.website,
        socials: input.socials,
        relationship: input.relationship,
        notes: input.notes,
        analysis: {
          positioning: '',
          audience: '',
          pricing: '',
          strengths: '',
          weaknesses: '',
          channels: '',
          source: '',
          updatedAt: '',
        },
        approximate: input.approximate,
        createdAt: stamp,
        updatedAt: stamp,
      }
      db.competitors.push(competitor)
      log({
        action: 'competitor.created',
        entityType: 'competitor',
        entityId: competitor.id,
        summary: `Added competitor ${competitor.name} for ${business!.name}.`,
        clientId: competitor.clientId,
      })
      persist()
      return competitor
    },

    async updateCompetitor(id: string, patch: Partial<CompetitorWrite>): Promise<Competitor> {
      requireAdmin()
      const existing = db.competitors.find((c) => c.id === id)
      if (!existing) throw new RepositoryError('Competitor not found.', 'not_found')
      const updated: Competitor = { ...existing, ...patch, businessId: existing.businessId, updatedAt: now() }
      db.competitors = db.competitors.map((c) => (c.id === id ? updated : c))
      persist()
      return updated
    },

    async setCompetitorAnalysis(id: string, analysis: Competitor['analysis']): Promise<Competitor> {
      requireAdmin()
      const existing = db.competitors.find((c) => c.id === id)
      if (!existing) throw new RepositoryError('Competitor not found.', 'not_found')
      const updated: Competitor = { ...existing, analysis: { ...analysis, updatedAt: now() }, updatedAt: now() }
      db.competitors = db.competitors.map((c) => (c.id === id ? updated : c))
      log({
        action: 'competitor.analysed',
        entityType: 'competitor',
        entityId: id,
        summary: `Updated the analysis for ${existing.name}.`,
        clientId: existing.clientId,
      })
      persist()
      return updated
    },

    async deleteCompetitor(id: string): Promise<void> {
      requireAdmin()
      const existing = db.competitors.find((c) => c.id === id)
      if (!existing) throw new RepositoryError('Competitor not found.', 'not_found')
      db.competitors = db.competitors.filter((c) => c.id !== id)
      log({
        action: 'competitor.deleted',
        entityType: 'competitor',
        entityId: id,
        summary: `Removed competitor ${existing.name}.`,
        clientId: existing.clientId,
      })
      persist()
    },

    async listDocuments(businessId: string): Promise<BusinessDocument[]> {
      const business = db.businesses.find((b) => b.id === businessId)
      assertBusinessAccess(business)
      return db.documents
        .filter((d) => d.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },

    async uploadDocument(input: DocumentWrite): Promise<BusinessDocument> {
      const business = db.businesses.find((b) => b.id === input.businessId)
      assertBusinessAccess(business)
      const stamp = now()
      const storagePath = `demo/${business!.clientId}/${Date.now()}-${input.file.name}`
      let demoDataUrl: string | undefined
      if (input.file.size <= 512 * 1024) {
        demoDataUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined)
          reader.onerror = () => resolve(undefined)
          reader.readAsDataURL(input.file)
        })
      }
      const document: BusinessDocument = {
        id: newId('doc'),
        businessId: input.businessId,
        clientId: business!.clientId,
        filename: input.file.name,
        mimeType: input.file.type || 'application/octet-stream',
        byteSize: input.file.size,
        category: input.category,
        storagePath,
        note: input.note,
        extractedText: input.extractedText ?? '',
        extractionStatus: input.extractionStatus ?? 'none',
        extractionNote: input.extractionNote ?? '',
        uploadedBy: currentUser.id,
        createdAt: stamp,
        demoDataUrl,
      }
      db.documents.push(document)
      log({
        action: 'document.uploaded',
        entityType: 'document',
        entityId: document.id,
        summary: `Uploaded ${document.filename} for ${business!.name}.`,
        clientId: business!.clientId,
      })
      persist()
      return document
    },

    async deleteDocument(id: string): Promise<void> {
      const document = db.documents.find((d) => d.id === id)
      if (!document) throw new RepositoryError('Document not found.', 'not_found')
      assertClientAccess(document.clientId)
      db.documents = db.documents.filter((d) => d.id !== id)
      log({
        action: 'document.deleted',
        entityType: 'document',
        entityId: id,
        summary: `Deleted ${document.filename}.`,
        clientId: document.clientId,
      })
      persist()
    },

    async setDocumentExtraction(
      id: string,
      extraction: { extractedText: string; status: BusinessDocument['extractionStatus']; note: string },
    ): Promise<BusinessDocument> {
      const existing = db.documents.find((d) => d.id === id)
      if (!existing) throw new RepositoryError('Document not found.', 'not_found')
      assertClientAccess(existing.clientId)
      const updated: BusinessDocument = {
        ...existing,
        extractedText: extraction.extractedText,
        extractionStatus: extraction.status,
        extractionNote: extraction.note,
      }
      db.documents = db.documents.map((d) => (d.id === id ? updated : d))
      persist()
      return updated
    },

    async documentUrl(document: BusinessDocument): Promise<string | null> {
      assertClientAccess(document.clientId)
      return document.demoDataUrl ?? null
    },

    async listScans(limit = 50): Promise<SiteScan[]> {
      // Demo mode keeps scans in this tab only: they are not part of the demo seed.
      return demoScans.slice(0, limit)
    },

    async getScan(id: string): Promise<SiteScan | null> {
      return demoScans.find((scan) => scan.id === id) ?? null
    },

    async createScan(input: SiteScanWrite): Promise<SiteScan> {
      const scan: SiteScan = {
        id: `scan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        url: input.url,
        businessId: input.businessId,
        businessName: input.businessName,
        report: input.report,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      }
      demoScans.unshift(scan)
      return scan
    },

    async deleteScan(id: string): Promise<void> {
      const index = demoScans.findIndex((scan) => scan.id === id)
      if (index >= 0) demoScans.splice(index, 1)
    },

    async shareScan(id: string): Promise<string> {
      const scan = demoScans.find((item) => item.id === id)
      if (!scan) throw new RepositoryError('That report no longer exists.', 'not_found')
      const base =
        scan.businessName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'report'
      const bytes = new Uint8Array(16)
      crypto.getRandomValues(bytes)
      const token = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
      const slug = `${base}-${token}`
      scan.shareSlug = slug
      scan.revokedAt = null
      return slug
    },

    async revokeScanShare(id: string): Promise<void> {
      const scan = demoScans.find((item) => item.id === id)
      if (!scan) return
      scan.shareSlug = null
      scan.revokedAt = new Date().toISOString()
    },

    async getSharedScan(slug: string): Promise<SharedScan | null> {
      const scan = demoScans.find((item) => item.shareSlug === slug && !item.revokedAt)
      if (!scan) return null
      return {
        id: scan.id,
        url: scan.url,
        businessName: scan.businessName,
        report: scan.report,
        createdAt: scan.createdAt,
      }
    },

    async listAudits(): Promise<Audit[]> {
      const scope = clientScope()
      if (!scope) return [...db.audits].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      return db.audits
        .filter((a) => a.clientId === scope && a.status === 'published')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },

    async listAuditsByBusiness(businessId: string): Promise<Audit[]> {
      const business = db.businesses.find((b) => b.id === businessId)
      assertBusinessAccess(business)
      return db.audits
        .filter((a) => a.businessId === businessId)
        .filter((a) => (isAdmin ? true : a.status === 'published'))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },

    async getAudit(id: string): Promise<Audit | null> {
      const audit = db.audits.find((a) => a.id === id)
      if (!audit) return null
      assertAuditAccess(audit)
      return audit
    },

    async createAudit(input: AuditWrite): Promise<Audit> {
      requireAdmin()
      const business = db.businesses.find((b) => b.id === input.businessId)
      if (!business) throw new RepositoryError('Business not found.', 'not_found')
      const stamp = now()
      const audit: Audit = {
        id: newId('aud'),
        businessId: business.id,
        clientId: business.clientId,
        title: input.title,
        status: 'draft',
        categories: input.categories,
        currentVersionId: null,
        createdAt: stamp,
        updatedAt: stamp,
        publishedAt: null,
        summary: input.summary,
      }
      const version: AuditVersion = {
        id: newId('ver'),
        auditId: audit.id,
        businessId: business.id,
        version: 1,
        createdAt: stamp,
        createdBy: currentUser.id,
        note: 'Initial version.',
        publishedAt: null,
        scores: computeScores({
          business,
          categories: audit.categories,
          assessments: [],
          findings: [],
          now: stamp,
        }),
      }
      audit.currentVersionId = version.id
      db.audits.push(audit)
      db.versions.push(version)
      log({
        action: 'audit.created',
        entityType: 'audit',
        entityId: audit.id,
        summary: `Created audit "${audit.title}" for ${business.name}.`,
        clientId: business.clientId,
      })
      persist()
      return audit
    },

    async updateAudit(id, patch): Promise<Audit> {
      requireAdmin()
      const existing = db.audits.find((a) => a.id === id)
      if (!existing) throw new RepositoryError('Audit not found.', 'not_found')
      const updated: Audit = { ...existing, ...patch, updatedAt: now() }
      db.audits = db.audits.map((a) => (a.id === id ? updated : a))
      if (patch.categories) {
        db.versions
          .filter((v) => v.auditId === id)
          .forEach((version) => replaceVersion(recompute(version)))
      }
      log({
        action: 'audit.updated',
        entityType: 'audit',
        entityId: id,
        summary: `Updated audit "${updated.title}".`,
        clientId: updated.clientId,
      })
      persist()
      return updated
    },

    async setAuditStatus(id: string, status: AuditStatus): Promise<Audit> {
      requireAdmin()
      const existing = db.audits.find((a) => a.id === id)
      if (!existing) throw new RepositoryError('Audit not found.', 'not_found')
      const updated: Audit = { ...existing, status, updatedAt: now() }
      db.audits = db.audits.map((a) => (a.id === id ? updated : a))
      log({
        action: 'audit.status_changed',
        entityType: 'audit',
        entityId: id,
        summary: `Set audit "${updated.title}" to ${status}.`,
        clientId: updated.clientId,
      })
      persist()
      return updated
    },

    async publishAudit(id: string): Promise<Audit> {
      requireAdmin()
      const audit = db.audits.find((a) => a.id === id)
      if (!audit) throw new RepositoryError('Audit not found.', 'not_found')
      const version = db.versions.find((v) => v.id === audit.currentVersionId)
      if (!version) throw new RepositoryError('This audit has no version to publish.', 'invalid')
      const assessments = db.assessments.filter((a) => a.versionId === version.id && a.rating !== null)
      if (assessments.length === 0) {
        throw new RepositoryError('Record at least one criterion assessment before publishing.', 'invalid')
      }
      const versionFindings = db.findings.filter((f) => f.versionId === version.id)
      const approved = versionFindings.filter((f) => f.status === 'approved')
      if (approved.length === 0) {
        throw new RepositoryError('Approve at least one finding before publishing.', 'invalid')
      }
      const stamp = now()
      db.findings = db.findings.map((f) =>
        f.versionId === version.id && f.status === 'approved' ? { ...f, status: 'published', updatedAt: stamp } : f,
      )
      const publishedVersion: AuditVersion = { ...version, publishedAt: stamp }
      replaceVersion(publishedVersion)
      const updated: Audit = {
        ...audit,
        status: 'published',
        publishedAt: stamp,
        updatedAt: stamp,
        currentVersionId: version.id,
      }
      db.audits = db.audits.map((a) => (a.id === id ? updated : a))
      log({
        action: 'audit.published',
        entityType: 'audit',
        entityId: id,
        summary: `Published version ${version.version} of "${audit.title}".`,
        clientId: audit.clientId,
      })
      persist()
      return updated
    },

    async createAuditVersion(input: AuditVersionDraft): Promise<AuditVersion> {
      requireAdmin()
      const audit = db.audits.find((a) => a.id === input.auditId)
      if (!audit) throw new RepositoryError('Audit not found.', 'not_found')
      const current = db.versions.find((v) => v.id === audit.currentVersionId)
      const nextNumber = Math.max(...db.versions.filter((v) => v.auditId === audit.id).map((v) => v.version)) + 1
      const stamp = now()
      const version: AuditVersion = {
        id: newId('ver'),
        auditId: audit.id,
        businessId: audit.businessId,
        version: nextNumber,
        createdAt: stamp,
        createdBy: currentUser.id,
        note: input.note,
        publishedAt: null,
        scores: computeScores({
          business: db.businesses.find((b) => b.id === audit.businessId) ?? null,
          categories: audit.categories,
          assessments: [],
          findings: [],
          now: stamp,
        }),
      }
      // Carry the previous evidence forward so the consultant edits instead of retyping.
      const clonedAssessments: CriterionAssessment[] = db.assessments
        .filter((a) => a.versionId === current?.id)
        .map((a) => ({ ...a, id: newId('asm'), versionId: version.id, auditId: audit.id, updatedAt: stamp }))
      const clonedFindings: Finding[] = db.findings
        .filter((f) => f.versionId === current?.id)
        .map((f) => ({
          ...f,
          id: newId('fnd'),
          versionId: version.id,
          status: f.status === 'resolved' ? 'resolved' : 'consultant_reviewed',
          createdAt: stamp,
          updatedAt: stamp,
        }))
      db.versions.push(version)
      db.assessments.push(...clonedAssessments)
      db.findings.push(...clonedFindings)
      const withScores = recompute(version)
      replaceVersion(withScores)
      db.audits = db.audits.map((a) =>
        a.id === audit.id ? { ...a, currentVersionId: version.id, updatedAt: stamp } : a,
      )
      log({
        action: 'audit.version_created',
        entityType: 'audit',
        entityId: audit.id,
        summary: `Created version ${version.version} of "${audit.title}".`,
        clientId: audit.clientId,
      })
      persist()
      return withScores
    },

    async listVersions(auditId: string): Promise<AuditVersion[]> {
      const audit = db.audits.find((a) => a.id === auditId)
      assertAuditAccess(audit)
      return db.versions
        .filter((v) => v.auditId === auditId)
        .filter((v) => (isAdmin ? true : v.publishedAt !== null))
        .sort((a, b) => b.version - a.version)
    },

    async getVersion(id: string): Promise<AuditVersion | null> {
      const version = db.versions.find((v) => v.id === id)
      if (!version) return null
      const audit = db.audits.find((a) => a.id === version.auditId)
      assertAuditAccess(audit)
      if (!isAdmin && version.publishedAt === null) {
        throw new RepositoryError('This version is not published yet.', 'forbidden')
      }
      return version
    },

    async listAssessments(versionId: string): Promise<CriterionAssessment[]> {
      const version = db.versions.find((v) => v.id === versionId)
      if (!version) throw new RepositoryError('Version not found.', 'not_found')
      const audit = db.audits.find((a) => a.id === version.auditId)
      assertAuditAccess(audit)
      if (!isAdmin) throw new RepositoryError('Assessments are consultant-only.', 'forbidden')
      return db.assessments.filter((a) => a.versionId === versionId)
    },

    async setAssessment(input: AssessmentWrite): Promise<CriterionAssessment> {
      requireAdmin()
      const version = db.versions.find((v) => v.id === input.versionId)
      if (!version) throw new RepositoryError('Version not found.', 'not_found')
      const existing = db.assessments.find(
        (a) => a.versionId === input.versionId && a.criterionKey === input.criterionKey,
      )
      const stamp = now()
      let record: CriterionAssessment
      if (existing) {
        record = { ...existing, rating: input.rating as Rating | null, note: input.note, updatedAt: stamp }
        db.assessments = db.assessments.map((a) => (a.id === existing.id ? record : a))
      } else {
        record = {
          id: newId('asm'),
          auditId: input.auditId,
          versionId: input.versionId,
          category: input.category,
          criterionKey: input.criterionKey,
          rating: input.rating,
          note: input.note,
          updatedAt: stamp,
        }
        db.assessments.push(record)
      }
      replaceVersion(recompute(version))
      persist()
      return record
    },

    async recomputeVersionScores(versionId: string) {
      const version = db.versions.find((v) => v.id === versionId)
      if (!version) throw new RepositoryError('Version not found.', 'not_found')
      const updated = recompute(version)
      replaceVersion(updated)
      persist()
      return updated.scores
    },

    async listFindings(versionId: string): Promise<Finding[]> {
      const version = db.versions.find((v) => v.id === versionId)
      if (!version) throw new RepositoryError('Version not found.', 'not_found')
      const audit = db.audits.find((a) => a.id === version.auditId)
      assertAuditAccess(audit)
      const rows = db.findings.filter((f) => f.versionId === versionId)
      if (isAdmin) return rows
      return rows.filter((f) => CLIENT_VISIBLE_FINDING_STATUSES.includes(f.status))
    },

    async listFindingsByAudit(auditId: string): Promise<Finding[]> {
      const audit = db.audits.find((a) => a.id === auditId)
      assertAuditAccess(audit)
      const rows = db.findings.filter((f) => f.auditId === auditId)
      return isAdmin ? rows : rows.filter((f) => CLIENT_VISIBLE_FINDING_STATUSES.includes(f.status))
    },

    async getFinding(id: string): Promise<Finding | null> {
      const finding = db.findings.find((f) => f.id === id)
      if (!finding) return null
      const audit = db.audits.find((a) => a.id === finding.auditId)
      assertAuditAccess(audit)
      if (!isAdmin && !CLIENT_VISIBLE_FINDING_STATUSES.includes(finding.status)) {
        throw new RepositoryError('This finding is not published yet.', 'forbidden')
      }
      return finding
    },

    async createFinding(auditId: string, versionId: string, input: FindingWrite): Promise<Finding> {
      requireAdmin()
      const audit = db.audits.find((a) => a.id === auditId)
      if (!audit) throw new RepositoryError('Audit not found.', 'not_found')
      const version = db.versions.find((v) => v.id === versionId)
      if (!version) throw new RepositoryError('Version not found.', 'not_found')
      const stamp = now()
      const finding: Finding = {
        ...input,
        id: newId('fnd'),
        auditId,
        versionId,
        businessId: audit.businessId,
        status: 'ai_generated',
        createdAt: stamp,
        updatedAt: stamp,
      }
      db.findings.push(finding)
      replaceVersion(recompute(version))
      log({
        action: 'finding.created',
        entityType: 'finding',
        entityId: finding.id,
        summary: `Added finding "${finding.title}" to "${audit.title}".`,
        clientId: audit.clientId,
      })
      persist()
      return finding
    },

    async updateFinding(id: string, patch: Partial<FindingWrite>): Promise<Finding> {
      requireAdmin()
      const existing = db.findings.find((f) => f.id === id)
      if (!existing) throw new RepositoryError('Finding not found.', 'not_found')
      const updated: Finding = { ...existing, ...patch, updatedAt: now() }
      db.findings = db.findings.map((f) => (f.id === id ? updated : f))
      const version = db.versions.find((v) => v.id === existing.versionId)
      if (version) replaceVersion(recompute(version))
      persist()
      return updated
    },

    async setFindingStatus(id: string, status: FindingStatus): Promise<Finding> {
      const existing = db.findings.find((f) => f.id === id)
      if (!existing) throw new RepositoryError('Finding not found.', 'not_found')
      const audit = db.audits.find((a) => a.id === existing.auditId)
      assertAuditAccess(audit)
      if (!isAdmin && status !== 'client_acknowledged') {
        throw new RepositoryError('Clients can only acknowledge a published finding.', 'forbidden')
      }
      if (!isAdmin && !CLIENT_VISIBLE_FINDING_STATUSES.includes(existing.status)) {
        throw new RepositoryError('This finding is not published yet.', 'forbidden')
      }
      const updated: Finding = { ...existing, status, updatedAt: now() }
      db.findings = db.findings.map((f) => (f.id === id ? updated : f))
      log({
        action: 'finding.status_changed',
        entityType: 'finding',
        entityId: id,
        summary: `Finding "${existing.title}" set to ${status.replace('_', ' ')}.`,
        clientId: existing.businessId ? audit?.clientId ?? null : null,
      })
      persist()
      return updated
    },

    async deleteFinding(id: string): Promise<void> {
      requireAdmin()
      const existing = db.findings.find((f) => f.id === id)
      if (!existing) throw new RepositoryError('Finding not found.', 'not_found')
      db.findings = db.findings.filter((f) => f.id !== id)
      const version = db.versions.find((v) => v.id === existing.versionId)
      if (version) replaceVersion(recompute(version))
      persist()
    },

    async listActionItems(businessId?: string): Promise<ActionItem[]> {
      const scope = clientScope()
      let rows = db.actionItems
      if (scope) rows = rows.filter((item) => db.businesses.some((b) => b.id === item.businessId && b.clientId === scope))
      if (businessId) {
        const business = db.businesses.find((b) => b.id === businessId)
        assertBusinessAccess(business)
        rows = rows.filter((item) => item.businessId === businessId)
      }
      return [...rows].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    },

    async createActionItem(input: ActionItemWrite): Promise<ActionItem> {
      requireAdmin()
      const business = db.businesses.find((b) => b.id === input.businessId)
      assertBusinessAccess(business)
      const stamp = now()
      const item: ActionItem = { ...input, id: newId('act'), createdAt: stamp, updatedAt: stamp }
      db.actionItems.push(item)
      log({
        action: 'action.created',
        entityType: 'action_item',
        entityId: item.id,
        summary: `Added action "${item.title}".`,
        clientId: business!.clientId,
      })
      persist()
      return item
    },

    async updateActionItem(id: string, patch: Partial<ActionItemWrite>): Promise<ActionItem> {
      const existing = db.actionItems.find((item) => item.id === id)
      if (!existing) throw new RepositoryError('Action not found.', 'not_found')
      const business = db.businesses.find((b) => b.id === existing.businessId)
      assertBusinessAccess(business)
      // Clients may change progress and accept or reject the recommendation, nothing else.
      const allowed: Partial<ActionItemWrite> = isAdmin
        ? patch
        : {
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.accepted !== undefined ? { accepted: patch.accepted } : {}),
          }
      const updated: ActionItem = { ...existing, ...allowed, updatedAt: now() }
      db.actionItems = db.actionItems.map((item) => (item.id === id ? updated : item))
      log({
        action: 'action.updated',
        entityType: 'action_item',
        entityId: id,
        summary: `"${updated.title}" set to ${updated.status.replace('_', ' ')}.`,
        clientId: business!.clientId,
      })
      persist()
      return updated
    },

    async deleteActionItem(id: string): Promise<void> {
      requireAdmin()
      db.actionItems = db.actionItems.filter((item) => item.id !== id)
      persist()
    },

    async listComments(entityType: CommentEntity, entityId: string): Promise<Comment[]> {
      const rows = db.comments.filter((c) => c.entityType === entityType && c.entityId === entityId)
      const scope = clientScope()
      const visible = scope
        ? rows.filter((c) => db.businesses.some((b) => b.id === c.businessId && b.clientId === scope))
        : rows
      return [...visible].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    },

    async createComment(input: CommentWrite): Promise<Comment> {
      const business = db.businesses.find((b) => b.id === input.businessId)
      assertBusinessAccess(business)
      if (!isAdmin && input.entityType === 'finding') {
        const finding = db.findings.find((f) => f.id === input.entityId)
        if (!finding || !CLIENT_VISIBLE_FINDING_STATUSES.includes(finding.status)) {
          throw new RepositoryError('You can only comment on published findings.', 'forbidden')
        }
      }
      const comment: Comment = {
        id: newId('cmt'),
        entityType: input.entityType,
        entityId: input.entityId,
        businessId: input.businessId,
        authorId: currentUser.id,
        authorName: currentUser.fullName,
        authorRole: currentUser.role,
        body: input.body,
        createdAt: now(),
      }
      db.comments.push(comment)
      log({
        action: 'comment.created',
        entityType: input.entityType,
        entityId: input.entityId,
        summary: `New message on ${input.entityType}.`,
        clientId: business!.clientId,
      })
      persist()
      return comment
    },

    async listNotes(auditId: string): Promise<ConsultantNote[]> {
      requireAdmin()
      return db.notes
        .filter((n) => n.auditId === auditId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },

    async createNote(input: NoteWrite): Promise<ConsultantNote> {
      requireAdmin()
      const note: ConsultantNote = {
        id: newId('note'),
        auditId: input.auditId,
        findingId: input.findingId,
        businessId: input.businessId,
        authorId: currentUser.id,
        body: input.body,
        createdAt: now(),
      }
      db.notes.push(note)
      persist()
      return note
    },

    async deleteNote(id: string): Promise<void> {
      requireAdmin()
      db.notes = db.notes.filter((n) => n.id !== id)
      persist()
    },

    async listReports(businessId?: string): Promise<ReportRecord[]> {
      const scope = clientScope()
      let rows = db.reports
      if (scope) rows = rows.filter((r) => db.businesses.some((b) => b.id === r.businessId && b.clientId === scope))
      if (businessId) rows = rows.filter((r) => r.businessId === businessId)
      return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },

    async recordReport(input): Promise<ReportRecord> {
      const business = db.businesses.find((b) => b.id === input.businessId)
      assertBusinessAccess(business)
      const record: ReportRecord = {
        ...input,
        id: newId('rep'),
        generatedBy: currentUser.id,
        createdAt: now(),
      }
      db.reports.push(record)
      log({
        action: 'report.generated',
        entityType: 'report',
        entityId: record.id,
        summary: `Generated a ${input.type.replace('_', ' ')} ${input.format.toUpperCase()} report.`,
        clientId: business!.clientId,
      })
      persist()
      return record
    },

    async listActivity(limit = 25): Promise<ActivityEntry[]> {
      const scope = clientScope()
      const rows = scope ? db.activity.filter((entry) => entry.clientId === scope) : db.activity
      return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit)
    },

    async logActivity(input): Promise<void> {
      log(input)
      persist()
    },

    async metrics(): Promise<WorkspaceMetrics> {
      requireAdmin()
      const publishedAudits = db.audits.filter((a) => a.status === 'published').length
      const awaitingReview = db.audits.filter((a) => a.status === 'under_review' || a.status === 'analyzing').length
      const activeActionPlans = new Set(
        db.actionItems.filter((item) => item.status !== 'done').map((item) => item.businessId),
      ).size
      return {
        totalClients: db.clients.length,
        totalBusinesses: db.businesses.length,
        totalAudits: db.audits.length,
        awaitingReview,
        publishedAudits,
        activeActionPlans,
      }
    },

    async resetDemoData(): Promise<void> {
      db = createDemoDatabase()
      persist()
    },
  }

  return repository
}
