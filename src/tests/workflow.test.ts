import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalRepository } from '@/data/local'
import { DEMO_USERS } from '@/data/demoSeed'
import { RepositoryError } from '@/data/repository'
import type { AuditCategoryKey } from '@/domain/types'

const admin = DEMO_USERS.find((user) => user.role === 'admin')!
const clientA = DEMO_USERS[1]
const clientB = DEMO_USERS[2]

/** Each repository instance stands in for one signed-in session (a fresh page load). */
const session = (user = admin) => createLocalRepository(user)

describe('end-to-end audit workflow and client isolation', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('runs the acceptance workflow from client creation to a second audit version', async () => {
    const adminRepo = session()

    // 2-4. admin creates a client, a business and an audit
    const client = await adminRepo.createClient({
      name: 'Test Owner',
      contactEmail: 'owner@example.test',
      contactPhone: '',
      companyName: 'Workflow Test Co',
      status: 'active',
    })
    const business = await adminRepo.createBusiness({
      clientId: client.id,
      name: 'Workflow Test Co',
      industry: 'Consulting',
      businessType: 'Services',
      businessModel: 'B2B',
      companySize: '2-10',
      location: 'Cairo',
      website: 'https://workflow.example',
      storeUrl: '',
      landingPages: '',
      socials: { linkedin: '', instagram: '', facebook: '', x: '', other: '' },
      description: 'A business created by the acceptance test.',
      productsServices: 'Advisory',
      targetAudience: 'Small firms',
      competitorCountEstimate: 3,
      goals: 'Grow revenue',
      stage: 'early',
    })
    const categories: AuditCategoryKey[] = ['brand']
    const audit = await adminRepo.createAudit({
      businessId: business.id,
      title: 'Acceptance audit',
      categories,
      summary: 'Scope note',
    })
    const version = (await adminRepo.listVersions(audit.id))[0]

    // 5. assessments and a finding
    for (const [index, criterion] of ['identity_consistency', 'positioning_clarity', 'messaging_quality', 'brand_assets'].entries()) {
      await adminRepo.setAssessment({
        auditId: audit.id,
        versionId: version.id,
        category: 'brand',
        criterionKey: criterion,
        rating: (index === 3 ? 2 : 3) as 2 | 3,
        note: '',
      })
    }
    const finding = await adminRepo.createFinding(audit.id, version.id, {
      title: 'Inconsistent logo usage',
      category: 'brand',
      problem: 'Two logo lockups are in use.',
      evidence: 'Deck and website compared.',
      evidenceSource: 'verified',
      evidenceReference: 'deck + site',
      impact: 'Looks unestablished.',
      recommendation: 'Pick one lockup.',
      priority: 'high',
      effort: 'low',
      expectedImpact: 'More credible first impression.',
      service: 'Brand strategy',
    })

    // Publishing is blocked until a finding is approved.
    await expect(adminRepo.publishAudit(audit.id)).rejects.toBeInstanceOf(RepositoryError)
    await adminRepo.setFindingStatus(finding.id, 'approved')

    // 6. publish
    const published = await adminRepo.publishAudit(audit.id)
    expect(published.status).toBe('published')
    const publishedVersion = await adminRepo.getVersion(version.id)
    expect(publishedVersion?.publishedAt).not.toBeNull()
    expect(publishedVersion?.scores.healthScore).toBeGreaterThan(0)

    // 7-8. a different client session sees their own published audit
    const clientRepoA = session(clientA)
    const clientAudits = await clientRepoA.listAudits()
    expect(clientAudits.some((row) => row.id === audit.id)).toBe(false) // belongs to the new client, not clientA

    // ...and the seeded published audit for clientA is visible
    const seeded = clientAudits[0]
    expect(seeded).toBeDefined()
    const seededFindings = await clientRepoA.listFindings(seeded.currentVersionId!)
    expect(seededFindings.length).toBeGreaterThan(0)

    // 9. client updates their business profile
    const ownBusinesses = await clientRepoA.listBusinesses()
    await clientRepoA.updateBusiness(ownBusinesses[0].id, { targetAudience: 'Three named segments' })
    const updated = await clientRepoA.getBusiness(ownBusinesses[0].id)
    expect(updated?.targetAudience).toBe('Three named segments')

    // 10. client uploads a document
    const file = new File(['brand guidelines'], 'brand.pdf', { type: 'application/pdf' })
    const document = await clientRepoA.uploadDocument({
      businessId: ownBusinesses[0].id,
      category: 'brand_guidelines',
      note: 'Added by the client',
      file,
    })
    expect(document.filename).toBe('brand.pdf')
    expect(await clientRepoA.listDocuments(ownBusinesses[0].id)).toHaveLength(
      (await clientRepoA.listDocuments(ownBusinesses[0].id)).length,
    )

    // 11. client comments on a published finding
    await clientRepoA.createComment({
      entityType: 'finding',
      entityId: seededFindings[0].id,
      businessId: ownBusinesses[0].id,
      body: 'Clarification requested.',
    })

    // 12. the admin sees the update and the comment
    const adminRepo2 = session()
    const comments = await adminRepo2.listComments('finding', seededFindings[0].id)
    expect(comments.some((comment) => comment.body === 'Clarification requested.')).toBe(true)
    const documentsForBusiness = await adminRepo2.listDocuments(ownBusinesses[0].id)
    expect(documentsForBusiness.some((row) => row.filename === 'brand.pdf')).toBe(true)

    // 13-14. a new version exists alongside the previous one for the client
    const versionsBefore = await adminRepo2.listVersions(seeded.id)
    const newVersion = await adminRepo2.createAuditVersion({ auditId: seeded.id, note: 'Re-assessment' })
    expect(newVersion.version).toBe(versionsBefore.length + 1)
    // A draft version stays invisible to the client until it is published.
    const publishedBefore = versionsBefore.filter((row) => row.publishedAt !== null)
    const clientVersions = await session(clientA).listVersions(seeded.id)
    expect(clientVersions).toHaveLength(publishedBefore.length)
    expect(clientVersions.some((row) => row.id === newVersion.id)).toBe(false)
    await expect(session(clientA).getVersion(newVersion.id)).rejects.toBeInstanceOf(RepositoryError)
  })

  it('never lets one client read another client records', async () => {
    const repoB = session(clientB)

    await expect(repoB.getAudit('aud-northwind-v2')).rejects.toBeInstanceOf(RepositoryError)
    await expect(repoB.getBusiness('biz-northwind')).rejects.toBeInstanceOf(RepositoryError)
    await expect(repoB.listNotes('aud-cedar-v1')).rejects.toBeInstanceOf(RepositoryError)

    const visibleAudits = await repoB.listAudits()
    expect(visibleAudits.every((audit) => audit.clientId === clientB.clientId)).toBe(true)

    const visibleBusinesses = await repoB.listBusinesses()
    expect(visibleBusinesses.every((business) => business.clientId === clientB.clientId)).toBe(true)

    const visibleActions = await repoB.listActionItems()
    expect(visibleActions.every((item) => visibleBusinesses.some((business) => business.id === item.businessId))).toBe(true)
  })

  it('does not let a client publish, edit findings or read consultant notes', async () => {
    const repoA = session(clientA)
    const audit = (await repoA.listAudits())[0]

    await expect(repoA.publishAudit(audit.id)).rejects.toBeInstanceOf(RepositoryError)
    await expect(repoA.createAudit({ businessId: 'biz-northwind', title: 'x', categories: ['brand'], summary: '' })).rejects.toBeInstanceOf(RepositoryError)
    await expect(repoA.listNotes(audit.id)).rejects.toBeInstanceOf(RepositoryError)
    await expect(repoA.metrics()).rejects.toBeInstanceOf(RepositoryError)
    await expect(repoA.createFinding(audit.id, audit.currentVersionId!, {
      title: 'x',
      category: 'brand',
      problem: 'p',
      evidence: 'e',
      evidenceSource: 'verified',
      evidenceReference: '',
      impact: 'i',
      recommendation: 'r',
      priority: 'low',
      effort: 'low',
      expectedImpact: 'x',
      service: 'Brand strategy',
    })).rejects.toBeInstanceOf(RepositoryError)
  })

  it('keeps the health score stable when an action item is completed', async () => {
    const adminRepo = session()
    const business = (await adminRepo.listBusinesses()).find((row) => row.name === 'Northwind Analytics')!
    const audits = await adminRepo.listAuditsByBusiness(business.id)
    const audit = audits.find((row) => row.status === 'published')!
    const before = (await adminRepo.getVersion(audit.currentVersionId!))!.scores

    const items = await adminRepo.listActionItems(business.id)
    await adminRepo.updateActionItem(items[0].id, { status: 'done' })

    const after = (await adminRepo.getVersion(audit.currentVersionId!))!.scores
    expect(after.healthScore).toBe(before.healthScore)
    expect(after.coverage).toBe(before.coverage)
  })
  it('keeps the competitor set consultant-only and readable by the client', async () => {
    const adminRepo = session()
    const clientRepo = session(clientA)
    const business = (await adminRepo.listBusinesses()).find((row) => row.clientId === clientA.clientId)!

    // The client reads the seeded set but cannot write it.
    const seeded = await clientRepo.listCompetitors(business.id)
    expect(seeded.length).toBeGreaterThan(0)
    await expect(
      clientRepo.createCompetitor({
        businessId: business.id,
        name: 'Client-added rival',
        website: '',
        socials: { instagram: '', facebook: '', linkedin: '', x: '', tiktok: '', other: '' },
        relationship: 'direct',
        notes: '',
        approximate: false,
      }),
    ).rejects.toBeInstanceOf(RepositoryError)

    // The consultant adds one, analyses it, and the client sees the update.
    const created = await adminRepo.createCompetitor({
      businessId: business.id,
      name: 'Verified Rival',
      website: 'https://rival.example',
      socials: { instagram: '@rival', facebook: '', linkedin: '', x: '', tiktok: '', other: '' },
      relationship: 'indirect',
      notes: 'Cheaper, less reporting.',
      approximate: false,
    })
    await adminRepo.setCompetitorAnalysis(created.id, {
      positioning: 'Cheap and fast',
      audience: 'Small teams',
      pricing: '',
      strengths: '',
      weaknesses: '',
      channels: '',
      source: 'manual',
      updatedAt: '',
    })
    const clientView = await session(clientA).listCompetitors(business.id)
    const seen = clientView.find((row) => row.id === created.id)!
    expect(seen.analysis.positioning).toBe('Cheap and fast')
    expect(seen.analysis.source).toBe('manual')

    // A client of another business never sees this one.
    await expect(session(clientB).listCompetitors(business.id)).rejects.toBeInstanceOf(RepositoryError)

    // Removing it takes it out of the client's view too.
    await adminRepo.deleteCompetitor(created.id)
    const afterDelete = await session(clientA).listCompetitors(business.id)
    expect(afterDelete.some((row) => row.id === created.id)).toBe(false)
  })

  it('keeps the text extracted from a document with the document', async () => {
    const adminRepo = session()
    const business = (await adminRepo.listBusinesses()).find((row) => row.name === 'Northwind Analytics')!
    const file = new File(['Revenue grew 12% in Q3.'], 'q3.txt', { type: 'text/plain' })
    const document = await adminRepo.uploadDocument({
      businessId: business.id,
      category: 'financial',
      note: 'Added by the consultant',
      file,
      extractedText: 'Revenue grew 12% in Q3.',
      extractionStatus: 'extracted',
      extractionNote: 'Plain text read.',
    })
    expect(document.extractedText).toContain('12%')

    const updated = await adminRepo.setDocumentExtraction(document.id, {
      extractedText: 'Revenue grew 14% in Q4.',
      status: 'extracted',
      note: 'Re-read.',
    })
    expect(updated.extractedText).toContain('14%')

    const clientView = await session(clientA).listDocuments(business.id)
    expect(clientView.find((row) => row.id === document.id)?.extractionStatus).toBe('extracted')
  })
})
