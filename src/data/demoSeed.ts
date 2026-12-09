import { computeScores } from '@/domain/scoring'
import type {
  ActionItem,
  ActivityEntry,
  AppUser,
  Audit,
  AuditCategoryKey,
  AuditVersion,
  Business,
  BusinessDocument,
  Client,
  Comment,
  Competitor,
  ConsultantNote,
  CriterionAssessment,
  Finding,
  Rating,
  ReportRecord,
  ScoreSnapshot,
} from '@/domain/types'

/**
 * Demo database. Every record here is fictional and labelled as demo data in the UI.
 * No real client information is used.
 */
export interface DemoDatabase {
  version: number
  users: AppUser[]
  clients: Client[]
  businesses: Business[]
  competitors: Competitor[]
  documents: BusinessDocument[]
  audits: Audit[]
  versions: AuditVersion[]
  assessments: CriterionAssessment[]
  findings: Finding[]
  actionItems: ActionItem[]
  comments: Comment[]
  notes: ConsultantNote[]
  reports: ReportRecord[]
  activity: ActivityEntry[]
}

export const DEMO_DB_VERSION = 2
export const DEMO_STORAGE_KEY = 'grometrix.demo.v2'

const iso = (daysAgo: number, hour = 10): string => {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

const dateOnly = (daysFromNow: number): string => {
  const date = new Date()
  date.setDate(date.getDate() + daysFromNow)
  return date.toISOString().slice(0, 10)
}

export const DEMO_USERS: AppUser[] = [
  {
    id: 'usr-admin',
    email: 'consultant@grometrix.demo',
    fullName: 'Nadia Fahmy',
    role: 'admin',
    clientId: null,
  },
  {
    id: 'usr-client-1',
    email: 'layla@northwind.example',
    fullName: 'Layla Mansour',
    role: 'client',
    clientId: 'cli-northwind',
  },
  {
    id: 'usr-client-2',
    email: 'omar@cedarandco.example',
    fullName: 'Omar Haddad',
    role: 'client',
    clientId: 'cli-cedar',
  },
]

const client1: Client = {
  id: 'cli-northwind',
  name: 'Layla Mansour',
  contactEmail: 'layla@northwind.example',
  contactPhone: '+20 100 000 0001',
  companyName: 'Northwind Analytics',
  status: 'active',
  createdAt: iso(120),
  updatedAt: iso(3),
}

const client2: Client = {
  id: 'cli-cedar',
  name: 'Omar Haddad',
  contactEmail: 'omar@cedarandco.example',
  contactPhone: '+20 100 000 0002',
  companyName: 'Cedar & Co Interiors',
  status: 'active',
  createdAt: iso(64),
  updatedAt: iso(6),
}

const emptySocials = { linkedin: '', instagram: '', facebook: '', x: '', other: '' }

const business1: Business = {
  id: 'biz-northwind',
  clientId: client1.id,
  name: 'Northwind Analytics',
  industry: 'Software / logistics analytics',
  businessType: 'B2B SaaS',
  businessModel: 'B2B subscription',
  companySize: '11-25 people',
  location: 'Cairo, Egypt',
  website: 'https://northwind.example',
  storeUrl: '',
  landingPages: 'https://northwind.example/roi-calculator',
  socials: { ...emptySocials, linkedin: 'https://linkedin.com/company/northwind-example' },
  description:
    'Northwind Analytics sells a subscription dashboard that helps mid-size logistics operators see fleet cost per route. Sold by a founder-led sales team to operations directors.',
  productsServices: 'Route cost analytics, fleet utilisation reporting, quarterly benchmark reports.',
  targetAudience: 'Operations directors at logistics companies with 50-500 vehicles in MENA.',
  competitorCountEstimate: 5,
  goals: 'Reach 40 paying accounts within 12 months and cut churn below 2% monthly.',
  stage: 'growing',
  createdAt: iso(118),
  updatedAt: iso(4),
}

const business2: Business = {
  id: 'biz-cedar',
  clientId: client2.id,
  name: 'Cedar & Co Interiors',
  industry: 'Interior design',
  businessType: 'Studio',
  businessModel: 'B2C and light B2B',
  companySize: '2-10 people',
  location: 'Alexandria, Egypt',
  website: 'https://cedarandco.example',
  storeUrl: '',
  landingPages: '',
  socials: { ...emptySocials, instagram: 'https://instagram.com/cedarandco-example' },
  description:
    'A residential interior design studio taking on 6-10 projects a year, mostly through Instagram and referrals, with a small furniture sourcing line.',
  productsServices: 'Full-home interior design, furnishing packages, single-room consultations.',
  targetAudience: 'Homeowners and new-apartment buyers in Alexandria and Cairo with a mid-to-high budget.',
  competitorCountEstimate: 4,
  goals: 'Fill the pipeline for the next two quarters and raise average project value by 20%.',
  stage: 'established',
  createdAt: iso(62),
  updatedAt: iso(9),
}

const business3: Business = {
  id: 'biz-academy',
  clientId: client1.id,
  name: 'Northwind Academy',
  industry: 'Professional training',
  businessType: 'Education',
  businessModel: 'B2B2C',
  companySize: '2-10 people',
  location: 'Cairo, Egypt',
  website: '',
  storeUrl: '',
  landingPages: '',
  socials: { ...emptySocials },
  description: 'A training arm selling short logistics operations courses. Early concept, no website yet.',
  productsServices: '',
  targetAudience: '',
  competitorCountEstimate: 0,
  goals: '',
  stage: 'early',
  createdAt: iso(21),
  updatedAt: iso(21),
}

type Ratings = Partial<Record<AuditCategoryKey, (Rating | null)[]>>

const CRITERIA_ORDER: Record<AuditCategoryKey, string[]> = {
  brand: ['identity_consistency', 'positioning_clarity', 'messaging_quality', 'brand_assets'],
  digital_ux: ['website_clarity', 'mobile_experience', 'performance', 'conversion_paths', 'content_quality'],
  marketing: ['channel_mix', 'targeting', 'content_engine', 'measurement', 'budget_efficiency'],
  sales_growth: ['pipeline_definition', 'followup_process', 'pricing_structure', 'retention'],
  finance: ['bookkeeping_hygiene', 'margin_visibility', 'cashflow_forecast', 'cost_structure'],
  operations: ['process_documentation', 'tooling_integration', 'delivery_quality', 'capacity_planning'],
  market_competitor: ['competitor_mapping', 'differentiation', 'market_sizing'],
}

function buildAssessments(
  auditId: string,
  versionId: string,
  ratings: Ratings,
  stamp: string,
): CriterionAssessment[] {
  const rows: CriterionAssessment[] = []
  for (const [category, values] of Object.entries(ratings) as [AuditCategoryKey, (Rating | null)[]][]) {
    const keys = CRITERIA_ORDER[category]
    values.forEach((rating, index) => {
      const criterionKey = keys[index]
      if (!criterionKey) return
      rows.push({
        id: `asm-${versionId}-${category}-${criterionKey}`,
        auditId,
        versionId,
        category,
        criterionKey,
        rating: rating ?? null,
        note: '',
        updatedAt: stamp,
      })
    })
  }
  return rows
}

type FindingSeed = {
  id: string
  category: AuditCategoryKey
  title: string
  problem: string
  evidence: string
  evidenceSource: Finding['evidenceSource']
  evidenceReference: string
  impact: string
  recommendation: string
  priority: Finding['priority']
  effort: Finding['effort']
  expectedImpact: string
  service: string
  status: Finding['status']
  createdDaysAgo: number
}

function buildFindings(
  seed: FindingSeed[],
  auditId: string,
  versionId: string,
  businessId: string,
): Finding[] {
  return seed.map((item) => ({
    id: item.id,
    auditId,
    versionId,
    businessId,
    category: item.category,
    title: item.title,
    problem: item.problem,
    evidence: item.evidence,
    evidenceSource: item.evidenceSource,
    evidenceReference: item.evidenceReference,
    impact: item.impact,
    recommendation: item.recommendation,
    priority: item.priority,
    effort: item.effort,
    expectedImpact: item.expectedImpact,
    service: item.service,
    status: item.status,
    createdAt: iso(item.createdDaysAgo),
    updatedAt: iso(item.createdDaysAgo - 1 < 0 ? 0 : item.createdDaysAgo - 1),
  }))
}

const audit1: Audit = {
  id: 'aud-northwind-v2',
  businessId: business1.id,
  clientId: client1.id,
  title: 'Northwind Analytics - Q4 growth audit',
  status: 'published',
  categories: ['brand', 'digital_ux', 'marketing', 'sales_growth', 'finance', 'operations'],
  currentVersionId: 'ver-northwind-2',
  createdAt: iso(44),
  updatedAt: iso(9),
  publishedAt: iso(9),
  summary:
    'Second full assessment. Measurement and positioning improved after the Q3 website work; the remaining drag is follow-up discipline and cash-flow visibility.',
}

const audit2: Audit = {
  id: 'aud-cedar-v1',
  businessId: business2.id,
  clientId: client2.id,
  title: 'Cedar & Co - first assessment',
  status: 'under_review',
  categories: ['brand', 'digital_ux', 'marketing', 'sales_growth', 'market_competitor'],
  currentVersionId: 'ver-cedar-1',
  createdAt: iso(18),
  updatedAt: iso(5),
  publishedAt: null,
  summary:
    'Baseline assessment of a referral-led studio. Demand exists; the gap is a repeatable way to capture and qualify it.',
}

const audit3: Audit = {
  id: 'aud-academy-v1',
  businessId: business3.id,
  clientId: client1.id,
  title: 'Northwind Academy - concept check',
  status: 'draft',
  categories: ['brand', 'marketing', 'market_competitor'],
  currentVersionId: 'ver-academy-1',
  createdAt: iso(14),
  updatedAt: iso(14),
  publishedAt: null,
  summary: 'Draft. Waiting on the business profile before any assessment is recorded.',
}

const ratingsNorthwindV1: Ratings = {
  brand: [2, 2, 3, null],
  digital_ux: [3, 2, 2, 2, null],
  marketing: [2, 2, 1, 2, null],
  sales_growth: [2, 1, 3, 2],
  finance: [3, 2, 1, 2],
  operations: [2, 1, 2, 2],
}

const ratingsNorthwindV2: Ratings = {
  brand: [3, 3, 3, 2],
  digital_ux: [3, 3, 3, 3, 2],
  marketing: [3, 2, 2, 3, 2],
  sales_growth: [3, 2, 3, 3],
  finance: [3, 3, 2, 2],
  operations: [2, 2, 3, 2],
}

const ratingsCedarV1: Ratings = {
  brand: [2, 2, 2, 1],
  digital_ux: [2, 1, 2, 2, 2],
  marketing: [1, 2, 1, 1, 2],
  sales_growth: [2, 1, 2, null],
  market_competitor: [1, 2, null],
}

const findingsNorthwindV1 = buildFindings(
  [
    {
      id: 'fnd-nw1-1',
      category: 'digital_ux',
      title: 'Homepage does not say what the product does in the first screen',
      problem:
        'The first screen shows a product screenshot and the line "Logistics intelligence, reimagined". A visitor cannot tell who the product is for or what changes for them.',
      evidence:
        'Homepage hero copy reviewed on 3 viewports. No mention of logistics operators, cost per route, or a next step above the fold.',
      evidenceSource: 'verified',
      evidenceReference: 'https://northwind.example (hero, reviewed 12 Oct)',
      impact:
        'Operations directors arriving from outbound email have to scroll and guess. The team reported a 1.1% visit-to-demo rate.',
      recommendation:
        'Rewrite the hero around the buyer and the outcome, then put one primary action above the fold.',
      priority: 'high',
      effort: 'low',
      expectedImpact: 'Clearer first screen typically lifts demo requests before any traffic changes.',
      service: 'Digital product & UX',
      status: 'resolved',
      createdDaysAgo: 44,
    },
    {
      id: 'fnd-nw1-2',
      category: 'marketing',
      title: 'No conversion tracking, so channel decisions are guesswork',
      problem:
        'Analytics records page views only. Demo requests are counted by hand in a spreadsheet, and paid campaigns are judged on clicks.',
      evidence:
        'Analytics property inspected: one page_view event, no form events. Campaign reports show clicks and spend only.',
      evidenceSource: 'verified',
      evidenceReference: 'Analytics property screenshot and October campaign export',
      impact: 'Spend cannot be tied to demos or revenue, so the weakest channel is invisible.',
      recommendation:
        'Define the demo-request event, wire it in the form and the thank-you page, and report cost per demo request by channel.',
      priority: 'critical',
      effort: 'medium',
      expectedImpact: 'Cost per qualified demo becomes visible within two weeks of tracking.',
      service: 'Performance marketing',
      status: 'resolved',
      createdDaysAgo: 44,
    },
  ],
  audit1.id,
  'ver-northwind-1',
  business1.id,
)

const findingsNorthwindV2 = buildFindings(
  [
    {
      id: 'fnd-nw2-1',
      category: 'sales_growth',
      title: 'Leads wait three days for a first reply',
      problem:
        'Inbound demo requests are answered from a shared inbox whenever someone checks it. There is no owner and no cadence.',
      evidence:
        'Eleven inbound requests over 30 days: median first reply 3.2 days, two requests never answered. Timestamps taken from the shared inbox export.',
      evidenceSource: 'verified',
      evidenceReference: 'Shared inbox export, 1-30 Nov (11 requests)',
      impact:
        'A three-day reply loses the moment when the buyer is comparing vendors, and it makes the pipeline look smaller than demand really is.',
      recommendation:
        'Assign one owner per request, reply within one working day, and move every qualified request into a tracked pipeline stage.',
      priority: 'critical',
      effort: 'low',
      expectedImpact: 'Recovering even a third of unanswered requests adds several demos a month at no media cost.',
      service: 'Sales enablement',
      status: 'published',
      createdDaysAgo: 10,
    },
    {
      id: 'fnd-nw2-2',
      category: 'finance',
      title: 'No cash-flow forecast, so hiring decisions are made blind',
      problem:
        'Revenue is tracked after the fact in the bookkeeping file. There is no rolling forecast, and the two planned hires are timed on gut feel.',
      evidence:
        'Bookkeeping file reviewed: monthly revenue and expenses to date, no forecast tab. Founder confirmed no forecast exists.',
      evidenceSource: 'client_provided',
      evidenceReference: 'Bookkeeping export provided 4 Nov; founder call notes',
      impact:
        'A single late enterprise invoice can put payroll at risk, and hiring is either too early or too late.',
      recommendation:
        'Build a 13-week rolling cash forecast with committed and expected items, reviewed on the first Monday of each month.',
      priority: 'high',
      effort: 'medium',
      expectedImpact: 'Gives a two-month warning before a cash gap and makes the hiring plan defensible.',
      service: 'Financial advisory',
      status: 'published',
      createdDaysAgo: 10,
    },
    {
      id: 'fnd-nw2-3',
      category: 'brand',
      title: 'Two visual identities in circulation',
      problem:
        'Sales decks and the website use different logo lockups, type and accent colour. Case studies carry a third look.',
      evidence:
        'Deck, website and two case-study PDFs compared side by side: three different accent colours and two logo lockups.',
      evidenceSource: 'verified',
      evidenceReference: 'Sales deck (Oct), website, case study PDFs',
      impact: 'Buyers comparing vendors read inconsistency as a small, young company.',
      recommendation:
        'Lock one logo system, one type pairing and one accent, publish a one-page brand sheet, and update the deck first.',
      priority: 'medium',
      effort: 'medium',
      expectedImpact: 'Faster deck production and a more credible first impression in enterprise deals.',
      service: 'Brand strategy',
      status: 'published',
      createdDaysAgo: 10,
    },
    {
      id: 'fnd-nw2-4',
      category: 'operations',
      title: 'Onboarding is rebuilt for every account',
      problem:
        'Each new account is set up from scratch. The steps live in the head of one implementation lead.',
      evidence:
        'No written onboarding process. Implementation lead described the steps verbally; two accounts show different data-mapping conventions.',
      evidenceSource: 'client_provided',
      evidenceReference: 'Call notes with implementation lead, 6 Nov',
      impact: 'Onboarding takes 3-4 weeks instead of one, which caps how many accounts the team can take on.',
      recommendation:
        'Document the onboarding checklist, standardise the data template, and hand accounts over with a written close-out.',
      priority: 'high',
      effort: 'medium',
      expectedImpact: 'Shorter time-to-value and room for more accounts with the same team.',
      service: 'Operations design',
      status: 'published',
      createdDaysAgo: 10,
    },
    {
      id: 'fnd-nw2-5',
      category: 'marketing',
      title: 'Retention is not measured, so churn arrives as a surprise',
      problem:
        'There is no monthly view of active accounts, downgrades or cancellations. Churn is discovered when a card payment fails.',
      evidence:
        'Billing export has subscriptions but no churn report; the team could not state last month\'s churn rate.',
      evidenceSource: 'client_provided',
      evidenceReference: 'Billing export and founder call notes',
      impact: 'Acquisition spend is wasted if the accounts that arrive leave without anyone noticing.',
      recommendation:
        'Produce a monthly account health report: active, at risk, churned, and expansion, with one owner.',
      priority: 'high',
      effort: 'low',
      expectedImpact: 'Earlier save conversations and a churn number that can be managed.',
      service: 'Sales enablement',
      status: 'published',
      createdDaysAgo: 10,
    },
    {
      id: 'fnd-nw2-6',
      category: 'market_competitor',
      title: 'Competitor pricing is unknown',
      problem:
        'The team cannot say how its pricing compares with the two regional vendors buyers also evaluate.',
      evidence:
        'No competitor pricing captured. Both competitors publish starting prices; neither was recorded.',
      evidenceSource: 'assumption',
      evidenceReference: 'Not yet gathered',
      impact: 'Deals stall at the pricing conversation because the team cannot position value against alternatives.',
      recommendation:
        'Capture published pricing and feature positioning for both competitors, and build a one-page comparison for sales.',
      priority: 'medium',
      effort: 'low',
      expectedImpact: 'Fewer pricing stalls and a defensible answer when buyers compare quotes.',
      service: 'Market research',
      status: 'published',
      createdDaysAgo: 10,
    },
  ],
  audit1.id,
  'ver-northwind-2',
  business1.id,
)

const findingsCedarV1 = buildFindings(
  [
    {
      id: 'fnd-ced-1',
      category: 'marketing',
      title: 'Every inquiry depends on Instagram DMs',
      problem:
        'All new work arrives through Instagram messages or referrals. There is no enquiry form, no email capture and no record of who asked what.',
      evidence:
        'Instagram account reviewed: 34 direct messages in 60 days, no link to a form. No website enquiry form exists.',
      evidenceSource: 'verified',
      evidenceReference: 'Instagram inbox review and website check, 24 Nov',
      impact: 'Enquiries that arrive while the studio is on site are lost, and nobody can follow up systematically.',
      recommendation:
        'Add a short enquiry form and an email capture, and reply from a single tracked inbox.',
      priority: 'critical',
      effort: 'low',
      expectedImpact: 'Captures enquiries that currently disappear, with a record for follow-up.',
      service: 'Digital product & UX',
      status: 'consultant_reviewed',
      createdDaysAgo: 6,
    },
    {
      id: 'fnd-ced-2',
      category: 'digital_ux',
      title: 'Website shows finished rooms but no price, scope or next step',
      problem:
        'The site is a gallery. There is no indication of project size, budget range or how to start, and it is hard to use on a phone.',
      evidence:
        'Five pages reviewed on desktop and mobile: gallery only, no pricing or process page, 4.2 MB of unoptimised images on the home page.',
      evidenceSource: 'verified',
      evidenceReference: 'https://cedarandco.example, reviewed 24 Nov',
      impact: 'Serious buyers cannot qualify themselves, so the studio spends calls on projects outside its range.',
      recommendation:
        'Add a process page, a starting-price range and one clear enquiry action; compress the gallery images.',
      priority: 'high',
      effort: 'medium',
      expectedImpact: 'Better-qualified enquiries and faster pages on mobile.',
      service: 'Digital product & UX',
      status: 'consultant_reviewed',
      createdDaysAgo: 6,
    },
    {
      id: 'fnd-ced-3',
      category: 'sales_growth',
      title: 'No follow-up after the first site visit',
      problem:
        'After a first visit the studio waits for the client to come back. There is no proposal deadline and no reminder.',
      evidence:
        'Six past projects reviewed: in four, more than two weeks passed between visit and proposal, with no interim contact.',
      evidenceSource: 'client_provided',
      evidenceReference: 'Project notes shared by the studio, 20 Nov',
      impact: 'Warm clients drift to other studios while the proposal waits.',
      recommendation:
        'Commit to a proposal within five working days and one follow-up call after it.',
      priority: 'high',
      effort: 'low',
      expectedImpact: 'Higher conversion on work already won at the visit stage.',
      service: 'Sales enablement',
      status: 'ai_generated',
      createdDaysAgo: 6,
    },
    {
      id: 'fnd-ced-4',
      category: 'brand',
      title: 'The studio looks like three different studios',
      problem:
        'Instagram, the website and the printed portfolio use different typography and different tones of voice.',
      evidence: 'Instagram grid, website and portfolio PDF compared: three typefaces and two spellings of the studio name.',
      evidenceSource: 'verified',
      evidenceReference: 'Instagram, website, portfolio PDF',
      impact: 'The studio reads as smaller and less established than it is.',
      recommendation: 'Choose one type pairing and one name form, and apply them to the three surfaces.',
      priority: 'medium',
      effort: 'low',
      expectedImpact: 'A more established first impression with no change in output.',
      service: 'Brand strategy',
      status: 'ai_generated',
      createdDaysAgo: 6,
    },
    {
      id: 'fnd-ced-5',
      category: 'market_competitor',
      title: 'Competitors are not named, so positioning is accidental',
      problem: 'The studio could not name the three studios it loses work to, or why it wins.',
      evidence: 'No competitor list exists. The owner named two studios only after prompting, with no comparison.',
      evidenceSource: 'missing',
      evidenceReference: 'Missing information: competitor list',
      impact: 'Pricing and pitch decisions are made without a reference point.',
      recommendation: 'Name five competitors, record their pricing and style, and write one paragraph on what the studio does differently.',
      priority: 'medium',
      effort: 'low',
      expectedImpact: 'A clearer pitch and more confident pricing.',
      service: 'Market research',
      status: 'ai_generated',
      createdDaysAgo: 6,
    },
  ],
  audit2.id,
  'ver-cedar-1',
  business2.id,
)

function snapshot(
  business: Business,
  categories: AuditCategoryKey[],
  assessments: CriterionAssessment[],
  findings: Finding[],
  computedAt: string,
): ScoreSnapshot {
  return computeScores({ business, categories, assessments, findings, now: computedAt })
}

const assessmentsV1 = buildAssessments(audit1.id, 'ver-northwind-1', ratingsNorthwindV1, iso(44))
const assessmentsV2 = buildAssessments(audit1.id, 'ver-northwind-2', ratingsNorthwindV2, iso(10))
const assessmentsCedar = buildAssessments(audit2.id, 'ver-cedar-1', ratingsCedarV1, iso(6))

const version1: AuditVersion = {
  id: 'ver-northwind-1',
  auditId: audit1.id,
  businessId: business1.id,
  version: 1,
  createdAt: iso(44),
  createdBy: 'usr-admin',
  note: 'Baseline assessment before the Q3 website and tracking work.',
  publishedAt: iso(42),
  scores: snapshot(business1, audit1.categories, assessmentsV1, findingsNorthwindV1, iso(44)),
}

const version2: AuditVersion = {
  id: 'ver-northwind-2',
  auditId: audit1.id,
  businessId: business1.id,
  version: 2,
  createdAt: iso(10),
  createdBy: 'usr-admin',
  note: 'Re-assessment after the website rewrite and conversion tracking went live.',
  publishedAt: iso(9),
  scores: snapshot(business1, audit1.categories, assessmentsV2, findingsNorthwindV2, iso(10)),
}

const versionCedar: AuditVersion = {
  id: 'ver-cedar-1',
  auditId: audit2.id,
  businessId: business2.id,
  version: 1,
  createdAt: iso(6),
  createdBy: 'usr-admin',
  note: 'First assessment.',
  publishedAt: null,
  scores: snapshot(business2, audit2.categories, assessmentsCedar, findingsCedarV1, iso(6)),
}

const versionAcademy: AuditVersion = {
  id: 'ver-academy-1',
  auditId: audit3.id,
  businessId: business3.id,
  version: 1,
  createdAt: iso(14),
  createdBy: 'usr-admin',
  note: 'Draft. No evidence gathered yet.',
  publishedAt: null,
  scores: snapshot(business3, audit3.categories, [], [], iso(14)),
}

const actionItems: ActionItem[] = [
  {
    id: 'act-1',
    businessId: business1.id,
    auditId: audit1.id,
    findingId: 'fnd-nw2-1',
    title: 'Assign one owner for every inbound demo request',
    description: 'Name a single owner for the shared inbox and set a one working day reply target with a tracked stage.',
    priority: 'critical',
    effort: 'low',
    expectedImpact: 'Recover unanswered requests and grow demos without new spend.',
    owner: 'Layla Mansour',
    dueDate: dateOnly(12),
    status: 'in_progress',
    horizon: 30,
    accepted: true,
    createdAt: iso(9),
    updatedAt: iso(2),
  },
  {
    id: 'act-2',
    businessId: business1.id,
    auditId: audit1.id,
    findingId: 'fnd-nw2-2',
    title: 'Build a 13-week rolling cash forecast',
    description: 'Committed and expected items, reviewed the first Monday of each month before the hiring decision.',
    priority: 'high',
    effort: 'medium',
    expectedImpact: 'Two months of warning before a cash gap.',
    owner: 'Layla Mansour',
    dueDate: dateOnly(30),
    status: 'not_started',
    horizon: 30,
    accepted: true,
    createdAt: iso(9),
    updatedAt: iso(9),
  },
  {
    id: 'act-3',
    businessId: business1.id,
    auditId: audit1.id,
    findingId: 'fnd-nw2-4',
    title: 'Document the onboarding checklist',
    description: 'One checklist, one data template, written close-out at handover.',
    priority: 'high',
    effort: 'medium',
    expectedImpact: 'Cut onboarding from weeks to days.',
    owner: 'Implementation lead',
    dueDate: dateOnly(52),
    status: 'not_started',
    horizon: 60,
    accepted: true,
    createdAt: iso(9),
    updatedAt: iso(9),
  },
  {
    id: 'act-4',
    businessId: business1.id,
    auditId: audit1.id,
    findingId: 'fnd-nw2-3',
    title: 'Publish a one-page brand sheet and update the sales deck',
    description: 'One logo system, one type pairing, one accent colour, applied to the deck first.',
    priority: 'medium',
    effort: 'medium',
    expectedImpact: 'A more credible first impression in enterprise deals.',
    owner: 'Layla Mansour',
    dueDate: dateOnly(70),
    status: 'blocked',
    horizon: 90,
    accepted: false,
    createdAt: iso(9),
    updatedAt: iso(3),
  },
  {
    id: 'act-5',
    businessId: business1.id,
    auditId: audit1.id,
    findingId: 'fnd-nw2-5',
    title: 'Start a monthly account health report',
    description: 'Active, at risk, churned, expansion, with one owner and a monthly review.',
    priority: 'high',
    effort: 'low',
    expectedImpact: 'A churn number that can be managed.',
    owner: 'Layla Mansour',
    dueDate: dateOnly(8),
    status: 'done',
    horizon: 30,
    accepted: true,
    createdAt: iso(9),
    updatedAt: iso(1),
  },
  {
    id: 'act-6',
    businessId: business2.id,
    auditId: audit2.id,
    findingId: 'fnd-ced-1',
    title: 'Add an enquiry form and a tracked studio inbox',
    description: 'Short form with budget range and project type, notifications to one inbox.',
    priority: 'critical',
    effort: 'low',
    expectedImpact: 'Stop losing enquiries that arrive while on site.',
    owner: 'Omar Haddad',
    dueDate: dateOnly(18),
    status: 'not_started',
    horizon: 30,
    accepted: null,
    createdAt: iso(5),
    updatedAt: iso(5),
  },
  {
    id: 'act-7',
    businessId: business2.id,
    auditId: audit2.id,
    findingId: 'fnd-ced-2',
    title: 'Add a process page and a starting price range',
    description: 'How a project runs, what it costs to start, and one clear enquiry action.',
    priority: 'high',
    effort: 'medium',
    expectedImpact: 'Better-qualified enquiries.',
    owner: 'Omar Haddad',
    dueDate: dateOnly(45),
    status: 'not_started',
    horizon: 60,
    accepted: null,
    createdAt: iso(5),
    updatedAt: iso(5),
  },
]

const documents: BusinessDocument[] = [
  {
    id: 'doc-1',
    businessId: business1.id,
    clientId: client1.id,
    filename: 'northwind-q3-campaign-report.pdf',
    mimeType: 'application/pdf',
    byteSize: 412000,
    category: 'campaign_report',
    storagePath: 'demo/cli-northwind/northwind-q3-campaign-report.pdf',
    note: 'Q3 paid campaign summary, provided by the client.',
    extractedText:
      'Q3 paid campaign summary\n\nSpend: EGP 148,000 across search and LinkedIn.\nLeads: 212, of which 31 booked a demo.\nCost per booked demo: EGP 4,774.\nBest performing: the ROI calculator landing page, 61 booked demos.\nWorst performing: display retargeting, 4 booked demos for EGP 21,000.\nNo campaign was measured past the booking step.',
    extractionStatus: 'extracted',
    extractionNote: '1 page read.',
    uploadedBy: 'usr-client-1',
    createdAt: iso(20),
  },
  {
    id: 'doc-2',
    businessId: business1.id,
    clientId: client1.id,
    filename: 'northwind-revenue-export-oct.csv',
    mimeType: 'text/csv',
    byteSize: 18400,
    category: 'financial',
    storagePath: 'demo/cli-northwind/northwind-revenue-export-oct.csv',
    note: 'Monthly revenue export used for the finance assessment.',
    extractedText:
      'month,revenue_egp,accounts,churned\n2026-07,412000,22,1\n2026-08,438500,24,2\n2026-09,441200,25,1\n2026-10,455900,27,2',
    extractionStatus: 'extracted',
    extractionNote: 'CSV rows read.',
    uploadedBy: 'usr-admin',
    createdAt: iso(12),
  },
]

const competitors: Competitor[] = [
  {
    id: 'cmp-1',
    businessId: business1.id,
    clientId: client1.id,
    name: 'RouteLedger',
    website: 'https://routeledger.example',
    socials: { instagram: '', facebook: '', linkedin: 'routeledger-example', x: 'routeledger', tiktok: '', other: '' },
    relationship: 'direct',
    notes: 'Sells to the same operations directors with a cheaper per-vehicle plan.',
    analysis: {
      positioning: 'Cheapest per-vehicle tracking, sold on price rather than insight.',
      audience: 'Fleet managers at 20-100 vehicle operators.',
      pricing: 'Published tiers from $2 per vehicle per month.',
      strengths: 'Clear pricing page, fast self-serve signup.',
      weaknesses: 'No benchmark reporting, no route-level cost model.',
      channels: 'Search ads, LinkedIn, partner referrals.',
      source: 'manual',
      updatedAt: iso(11),
    },
    approximate: false,
    createdAt: iso(30),
    updatedAt: iso(11),
  },
  {
    id: 'cmp-2',
    businessId: business1.id,
    clientId: client1.id,
    name: 'MENA Fleet Insights',
    website: 'https://menafleet.example',
    socials: { instagram: '', facebook: '', linkedin: '', x: '', tiktok: '', other: '' },
    relationship: 'indirect',
    notes: 'Consultancy that hands over spreadsheets rather than a product.',
    analysis: {
      positioning: 'Advisory-led fleet reviews with a spreadsheet deliverable.',
      audience: 'Enterprise logistics groups running 500+ vehicles.',
      pricing: 'Quote only, project priced.',
      strengths: 'Senior credibility and existing enterprise relationships.',
      weaknesses: 'No live dashboard; every review is manual.',
      channels: 'Direct sales, industry events.',
      source: 'manual',
      updatedAt: iso(11),
    },
    approximate: false,
    createdAt: iso(30),
    updatedAt: iso(11),
  },
  {
    id: 'cmp-3',
    businessId: business1.id,
    clientId: client1.id,
    name: 'In-house spreadsheets',
    website: '',
    socials: { instagram: '', facebook: '', linkedin: '', x: '', tiktok: '', other: '' },
    relationship: 'adjacent',
    notes: 'The real default: most prospects do this today.',
    analysis: {
      positioning: 'Free and already in place.',
      audience: '',
      pricing: '',
      strengths: '',
      weaknesses: '',
      channels: '',
      source: '',
      updatedAt: '',
    },
    approximate: true,
    createdAt: iso(30),
    updatedAt: iso(30),
  },
]

const comments: Comment[] = [
  {
    id: 'cmt-1',
    entityType: 'finding',
    entityId: 'fnd-nw2-1',
    businessId: business1.id,
    authorId: 'usr-client-1',
    authorName: 'Layla Mansour',
    authorRole: 'client',
    body: 'The three-day figure is fair. Can we keep the one-day target for qualified requests only? Some enquiries are not a fit.',
    createdAt: iso(7),
  },
  {
    id: 'cmt-2',
    entityType: 'finding',
    entityId: 'fnd-nw2-1',
    businessId: business1.id,
    authorId: 'usr-admin',
    authorName: 'Nadia Fahmy',
    authorRole: 'admin',
    body: 'Yes. The target applies to requests that match your stated profile. I will make that explicit in the recommendation.',
    createdAt: iso(6),
  },
  {
    id: 'cmt-3',
    entityType: 'audit',
    entityId: audit1.id,
    businessId: business1.id,
    authorId: 'usr-client-1',
    authorName: 'Layla Mansour',
    authorRole: 'client',
    body: 'Requesting a re-assessment of the finance category once the forecast is in place.',
    createdAt: iso(4),
  },
]

const notes: ConsultantNote[] = [
  {
    id: 'note-1',
    auditId: audit1.id,
    findingId: 'fnd-nw2-1',
    businessId: business1.id,
    authorId: 'usr-admin',
    body: 'Internal: the founder is the bottleneck on replies but does not want to hand over pricing conversations. Watch for this in the next review.',
    createdAt: iso(8),
  },
  {
    id: 'note-2',
    auditId: audit1.id,
    findingId: null,
    businessId: business1.id,
    authorId: 'usr-admin',
    body: 'Internal: hiring plan depends on the enterprise pilot closing in January. Do not recommend adding headcount before the cash forecast exists.',
    createdAt: iso(5),
  },
]

const activity: ActivityEntry[] = [
  {
    id: 'log-1',
    actorId: 'usr-admin',
    actorName: 'Nadia Fahmy',
    actorRole: 'admin',
    action: 'audit.published',
    entityType: 'audit',
    entityId: audit1.id,
    summary: 'Published version 2 of the Northwind Analytics audit.',
    clientId: client1.id,
    createdAt: iso(9, 15),
  },
  {
    id: 'log-2',
    actorId: 'usr-client-1',
    actorName: 'Layla Mansour',
    actorRole: 'client',
    action: 'comment.created',
    entityType: 'finding',
    entityId: 'fnd-nw2-1',
    summary: 'Commented on "Leads wait three days for a first reply".',
    clientId: client1.id,
    createdAt: iso(7, 11),
  },
  {
    id: 'log-3',
    actorId: 'usr-client-1',
    actorName: 'Layla Mansour',
    actorRole: 'client',
    action: 'action.updated',
    entityType: 'action_item',
    entityId: 'act-1',
    summary: 'Moved "Assign one owner for every inbound demo request" to In progress.',
    clientId: client1.id,
    createdAt: iso(2, 9),
  },
  {
    id: 'log-4',
    actorId: 'usr-admin',
    actorName: 'Nadia Fahmy',
    actorRole: 'admin',
    action: 'document.uploaded',
    entityType: 'document',
    entityId: 'doc-2',
    summary: 'Uploaded northwind-revenue-export-oct.csv for Northwind Analytics.',
    clientId: client1.id,
    createdAt: iso(12, 16),
  },
  {
    id: 'log-5',
    actorId: 'usr-admin',
    actorName: 'Nadia Fahmy',
    actorRole: 'admin',
    action: 'audit.created',
    entityType: 'audit',
    entityId: audit2.id,
    summary: 'Created the first assessment for Cedar & Co Interiors.',
    clientId: client2.id,
    createdAt: iso(18, 12),
  },
]

export function createDemoDatabase(): DemoDatabase {
  return {
    version: DEMO_DB_VERSION,
    users: DEMO_USERS,
    clients: [client1, client2],
    businesses: [business1, business2, business3],
    competitors,
    documents,
    audits: [audit1, audit2, audit3],
    versions: [version1, version2, versionCedar, versionAcademy],
    assessments: [...assessmentsV1, ...assessmentsV2, ...assessmentsCedar],
    findings: [...findingsNorthwindV1, ...findingsNorthwindV2, ...findingsCedarV1],
    actionItems,
    comments,
    notes,
    reports: [],
    activity,
  }
}
