import type {
  ActionStatus,
  AuditCategoryKey,
  AuditStatus,
  DocumentCategory,
  Effort,
  EvidenceSource,
  FindingStatus,
  Horizon,
  Priority,
  ReportType,
  BusinessStage,
} from './types'

export interface CriterionDefinition {
  key: string
  label: string
  description: string
}

export interface CategoryDefinition {
  key: AuditCategoryKey
  label: string
  shortLabel: string
  description: string
  /** Initial weight from the brief. Weights are configuration, not constants of nature. */
  defaultWeight: number
  criteria: CriterionDefinition[]
}

/**
 * Seven audit categories from the brief. The suggested weights cover six of them
 * and total 100; Market & Competitor Intelligence ships at weight 0, so it informs
 * the report without changing the health score until weights are reviewed.
 */
export const AUDIT_CATEGORIES: CategoryDefinition[] = [
  {
    key: 'brand',
    label: 'Brand Audit',
    shortLabel: 'Brand',
    description: 'Identity consistency, positioning, messaging and brand assets.',
    defaultWeight: 15,
    criteria: [
      { key: 'identity_consistency', label: 'Identity consistency', description: 'Logo, palette and typography applied consistently across every touchpoint.' },
      { key: 'positioning_clarity', label: 'Positioning clarity', description: 'A clear statement of who the business serves and why it wins.' },
      { key: 'messaging_quality', label: 'Messaging quality', description: 'Copy explains the offer in the audience language, without jargon.' },
      { key: 'brand_assets', label: 'Brand asset library', description: 'Guidelines, templates and source files exist and are usable.' },
    ],
  },
  {
    key: 'digital_ux',
    label: 'Digital Presence & UX Audit',
    shortLabel: 'Digital & UX',
    description: 'Website clarity, mobile experience, performance and conversion paths.',
    defaultWeight: 20,
    criteria: [
      { key: 'website_clarity', label: 'Website clarity', description: 'A first-time visitor can tell what is offered and what to do next.' },
      { key: 'mobile_experience', label: 'Mobile experience', description: 'Layout, tap targets and reading order hold up on a phone.' },
      { key: 'performance', label: 'Performance', description: 'Pages load quickly on an average connection.' },
      { key: 'conversion_paths', label: 'Conversion paths', description: 'Primary actions are obvious and reachable from every page.' },
      { key: 'content_quality', label: 'Content quality', description: 'Pages answer real buyer questions with current, specific content.' },
    ],
  },
  {
    key: 'marketing',
    label: 'Marketing Audit',
    shortLabel: 'Marketing',
    description: 'Channel mix, targeting, content engine, measurement and budget efficiency.',
    defaultWeight: 20,
    criteria: [
      { key: 'channel_mix', label: 'Channel mix', description: 'Active channels match where the audience actually is.' },
      { key: 'targeting', label: 'Targeting', description: 'Audiences are defined and reachable, not "everyone".' },
      { key: 'content_engine', label: 'Content engine', description: 'A repeatable process produces content on a schedule.' },
      { key: 'measurement', label: 'Measurement', description: 'Analytics and conversion tracking are configured and reviewed.' },
      { key: 'budget_efficiency', label: 'Budget efficiency', description: 'Spend is tied to a cost per result the business can defend.' },
    ],
  },
  {
    key: 'sales_growth',
    label: 'Sales & Growth Audit',
    shortLabel: 'Sales & Growth',
    description: 'Pipeline definition, follow-up, pricing and retention.',
    defaultWeight: 15,
    criteria: [
      { key: 'pipeline_definition', label: 'Pipeline definition', description: 'Stages are defined and every opportunity has a next step.' },
      { key: 'followup_process', label: 'Follow-up process', description: 'Leads are contacted on a defined cadence, with ownership.' },
      { key: 'pricing_structure', label: 'Pricing structure', description: 'Pricing is documented, consistent and margin-aware.' },
      { key: 'retention', label: 'Retention', description: 'Repeat purchase or renewal is measured and managed.' },
    ],
  },
  {
    key: 'finance',
    label: 'Business & Financial Audit',
    shortLabel: 'Finance',
    description: 'Bookkeeping hygiene, margin visibility, cash-flow forecast and cost structure.',
    defaultWeight: 15,
    criteria: [
      { key: 'bookkeeping_hygiene', label: 'Bookkeeping hygiene', description: 'Books are current and reconciled monthly.' },
      { key: 'margin_visibility', label: 'Margin visibility', description: 'Gross margin per product or service is known.' },
      { key: 'cashflow_forecast', label: 'Cash-flow forecast', description: 'A rolling forecast exists and is reviewed.' },
      { key: 'cost_structure', label: 'Cost structure', description: 'Fixed and variable costs are separated and reviewed.' },
    ],
  },
  {
    key: 'operations',
    label: 'Operations Audit',
    shortLabel: 'Operations',
    description: 'Process documentation, tooling, delivery quality and capacity planning.',
    defaultWeight: 15,
    criteria: [
      { key: 'process_documentation', label: 'Process documentation', description: 'Core processes are written down and followed.' },
      { key: 'tooling_integration', label: 'Tooling integration', description: 'Tools share data instead of requiring manual re-entry.' },
      { key: 'delivery_quality', label: 'Delivery quality', description: 'Delivery has a quality check and a defined handover.' },
      { key: 'capacity_planning', label: 'Capacity planning', description: 'Workload is planned against available capacity.' },
    ],
  },
  {
    key: 'market_competitor',
    label: 'Market & Competitor Intelligence',
    shortLabel: 'Market',
    description: 'Competitor mapping, differentiation and market sizing.',
    defaultWeight: 0,
    criteria: [
      { key: 'competitor_mapping', label: 'Competitor mapping', description: 'Direct and indirect competitors are named and tracked.' },
      { key: 'differentiation', label: 'Differentiation', description: 'The offer is meaningfully different from the closest alternatives.' },
      { key: 'market_sizing', label: 'Market sizing', description: 'The addressable market and its growth are understood.' },
    ],
  },
]

export const CATEGORY_MAP: Record<AuditCategoryKey, CategoryDefinition> = AUDIT_CATEGORIES.reduce(
  (acc, category) => {
    acc[category.key] = category
    return acc
  },
  {} as Record<AuditCategoryKey, CategoryDefinition>,
)

export const DEFAULT_WEIGHTS: Record<AuditCategoryKey, number> = AUDIT_CATEGORIES.reduce(
  (acc, category) => {
    acc[category.key] = category.defaultWeight
    return acc
  },
  {} as Record<AuditCategoryKey, number>,
)

export const RATING_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'Absent',
  1: 'Critical gaps',
  2: 'Needs work',
  3: 'Solid',
  4: 'Strong',
}

export const RATING_HELP =
  'Rate each criterion 0-4 against the evidence you have. Leave it unassessed when you do not have evidence: unassessed criteria are excluded from the score and lower Data Coverage instead of being counted as a pass or a fail.'

export const AUDIT_STATUS_LABELS: Record<AuditStatus, string> = {
  draft: 'Draft',
  analyzing: 'Analyzing',
  under_review: 'Under Review',
  published: 'Published',
  archived: 'Archived',
}

export const FINDING_STATUS_LABELS: Record<FindingStatus, string> = {
  ai_generated: 'AI Generated',
  consultant_reviewed: 'Consultant Reviewed',
  approved: 'Approved',
  published: 'Published',
  client_acknowledged: 'Client Acknowledged',
  resolved: 'Resolved',
}

export const EVIDENCE_LABELS: Record<EvidenceSource, string> = {
  verified: 'Verified',
  client_provided: 'Client provided',
  assumption: 'Assumption',
  missing: 'Missing information',
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const EFFORT_LABELS: Record<Effort, string> = {
  low: 'Low effort',
  medium: 'Medium effort',
  high: 'High effort',
}

export const ACTION_STATUS_LABELS: Record<ActionStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
}

export const HORIZONS: Horizon[] = [30, 60, 90]

export const BUSINESS_STAGE_LABELS: Record<BusinessStage, string> = {
  idea: 'Idea',
  early: 'Early stage',
  growing: 'Growing',
  established: 'Established',
  scaling: 'Scaling',
}

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  brand_guidelines: 'Brand guidelines',
  company_profile: 'Company profile',
  marketing_plan: 'Marketing plan',
  campaign_report: 'Campaign report',
  sales_report: 'Sales report',
  financial: 'Financial spreadsheet',
  product_info: 'Product / service information',
  other: 'Other',
}

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  executive_summary: 'Executive Summary',
  detailed_audit: 'Detailed Audit',
  action_plan: 'Growth Action Plan',
}

export const SERVICES = [
  'Brand strategy',
  'Digital product & UX',
  'Performance marketing',
  'Sales enablement',
  'Financial advisory',
  'Operations design',
  'Market research',
] as const

export const ACCEPTED_UPLOAD_TYPES =
  '.pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.txt'

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

/** Fields that count toward business profile completeness. */
export const PROFILE_FIELDS = [
  'name',
  'industry',
  'businessType',
  'businessModel',
  'companySize',
  'location',
  'website',
  'description',
  'productsServices',
  'targetAudience',
  // Numeric: counts when the consultant has estimated the market size.
  'competitorCountEstimate',
  'goals',
  'stage',
] as const
