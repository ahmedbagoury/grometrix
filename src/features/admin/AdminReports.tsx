import { useEffect, useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useRepository, useSession } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { AuditVersion, ReportRecord, ReportType } from '@/domain/types'
import { REPORT_TYPE_LABELS } from '@/domain/constants'
import { formatDateTime } from '@/domain/format'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/Field'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { downloadExcel } from '@/reports/excel'

export function AdminReports() {
  const repo = useRepository()
  const { config } = useSession()
  const toast = useToast()
  const [businessId, setBusinessId] = useState('')
  const [auditId, setAuditId] = useState('')
  const [versionId, setVersionId] = useState('')
  const [reportType, setReportType] = useState<ReportType>('executive_summary')
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null)

  const state = useAsync(async () => {
    const [businesses, audits, reports] = await Promise.all([
      repo.listBusinesses(),
      repo.listAudits(),
      repo.listReports(),
    ])
    return { businesses, audits, reports }
  }, [repo])

  const versions = useAsync(async () => (auditId ? repo.listVersions(auditId) : []), [auditId, repo])

  useEffect(() => {
    if (!businessId && state.data?.businesses.length) setBusinessId(state.data.businesses[0].id)
  }, [state.data, businessId])

  useEffect(() => {
    const first = state.data?.audits.find((audit) => audit.businessId === businessId)
    setAuditId(first?.id ?? '')
  }, [businessId, state.data])

  useEffect(() => {
    const published = versions.data?.find((version) => version.publishedAt !== null) ?? versions.data?.[0]
    setVersionId(published?.id ?? '')
  }, [versions.data])

  if (state.loading) return <LoadingBlock rows={5} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { businesses, audits, reports } = state.data ?? { businesses: [], audits: [], reports: [] }
  const businessAudits = audits.filter((audit) => audit.businessId === businessId)

  const generate = async (format: 'pdf' | 'xlsx') => {
    const version = (versions.data ?? []).find((entry) => entry.id === versionId)
    const audit = audits.find((entry) => entry.id === auditId)
    const business = businesses.find((entry) => entry.id === businessId)
    if (!version || !audit || !business) {
      toast.error('Choose a business, an audit and a version first.')
      return
    }
    setBusy(format)
    try {
      const [findings, actionItems, allVersions] = await Promise.all([
        repo.listFindings(version.id),
        repo.listActionItems(business.id),
        repo.listVersions(audit.id),
      ])
      const previous = allVersions.find((entry) => entry.version === version.version - 1) ?? null
      const data = {
        business,
        audit,
        version,
        previous,
        findings,
        actionItems,
        generatedAt: new Date().toISOString(),
        isDemo: config.mode === 'demo',
      }
      if (format === 'pdf') {
        const { downloadPdf } = await import('@/reports/pdf')
        downloadPdf(data, reportType)
      }
      else await downloadExcel(data)
      await repo.recordReport({ businessId: business.id, auditId: audit.id, versionId: version.id, type: reportType, format })
      toast.success(`${REPORT_TYPE_LABELS[reportType]} exported as ${format.toUpperCase()}`)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not generate the report.')
    } finally {
      setBusy(null)
    }
  }

  const columns: Column<ReportRecord>[] = [
    { key: 'type', header: 'Report', render: (report) => <span className="font-medium text-ink">{REPORT_TYPE_LABELS[report.type]}</span> },
    {
      key: 'business',
      header: 'Business',
      render: (report) => <span className="text-meta">{businesses.find((business) => business.id === report.businessId)?.name ?? '—'}</span>,
    },
    { key: 'format', header: 'Format', render: (report) => <span className="text-meta uppercase">{report.format}</span> },
    { key: 'when', header: 'Generated', align: 'right', render: (report) => <span className="text-micro text-muted">{formatDateTime(report.createdAt)}</span> },
  ]

  return (
    <div>
      <PageHeader title="Reports" description="Export the executive summary, the detailed audit or the growth action plan." />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader title="Generate a report" description="Only published versions should be sent to a client." />
          <CardBody className="flex flex-col gap-4">
            <Field label="Business" htmlFor="report-business">
              <Select id="report-business" value={businessId} onChange={(event) => setBusinessId(event.target.value)}>
                {businesses.map((business) => (
                  <option key={business.id} value={business.id}>
                    {business.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Audit" htmlFor="report-audit">
              <Select id="report-audit" value={auditId} onChange={(event) => setAuditId(event.target.value)}>
                {businessAudits.length === 0 ? <option value="">No audits for this business</option> : null}
                {businessAudits.map((audit) => (
                  <option key={audit.id} value={audit.id}>
                    {audit.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Version" htmlFor="report-version" hint="Earlier versions stay exportable for comparison.">
              <Select id="report-version" value={versionId} onChange={(event) => setVersionId(event.target.value)}>
                {(versions.data ?? []).map((version: AuditVersion) => (
                  <option key={version.id} value={version.id}>
                    v{version.version} · {version.publishedAt ? 'published' : 'not published'} · health {version.scores.healthScore ?? '—'}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Report" htmlFor="report-type">
              <Select id="report-type" value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)}>
                {Object.entries(REPORT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button icon={<FileText size={16} aria-hidden />} loading={busy === 'pdf'} onClick={() => void generate('pdf')}>
                Export PDF
              </Button>
              <Button
                variant="secondary"
                icon={<FileSpreadsheet size={16} aria-hidden />}
                loading={busy === 'xlsx'}
                onClick={() => void generate('xlsx')}
              >
                Export Excel
              </Button>
            </div>
            <p className="text-micro text-muted">
              PDF is generated in the browser with the GROMETRIX header and footer. Excel includes a summary sheet, category
              scores, findings and the action plan.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Generated reports" description="A record of every export, per business." />
          {reports.length === 0 ? (
            <EmptyState title="No reports yet" description="Generate one to see it listed here." icon={<Download size={18} />} />
          ) : (
            <DataTable columns={columns} rows={reports} rowKey={(report) => report.id} />
          )}
        </Card>
      </div>
    </div>
  )
}
