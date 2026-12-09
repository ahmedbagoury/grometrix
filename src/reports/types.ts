import type { ActionItem, Audit, AuditVersion, Business, Finding } from '@/domain/types'

export interface ReportData {
  business: Business
  audit: Audit
  version: AuditVersion
  previous?: AuditVersion | null
  findings: Finding[]
  actionItems: ActionItem[]
  generatedAt: string
  isDemo: boolean
}
