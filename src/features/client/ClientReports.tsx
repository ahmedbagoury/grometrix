import { useEffect, useState } from 'react'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { useRepository, useSession } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { ReportType } from '@/domain/types'
import { REPORT_TYPE_LABELS } from '@/domain/constants'
import { formatDateTime } from '@/domain/format'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/Field'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { downloadExcel } from '@/reports/excel'
import type { ReportRecord } from '@/domain/types'

export function ClientReports() {
  const repo = useRepository()
  const { config } = useSession()
  const toast = useToast()
  const [auditId, setAuditId] = useState('')
  const [versionId, setVersionId] = useState('')
  const [reportType, setReportType] = useState<ReportType>('executive_summary')
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null)

  const state = useAsync(async () => {
    const businesses = await repo.listBusinesses()
    const business = businesses[0] ?? null
    const audits = business ? await repo.listAuditsByBusiness(business.id) : []
    const reports = await repo.listReports()
    return { business, audits, reports }
  }, [repo])

  const versions = useAsync(async () => (auditId ? repo.listVersions(auditId) : []), [auditId, repo])

  useEffect(() => {
    if (!auditId && state.data?.audits.length) setAuditId(state.data.audits[0].id)
  }, [state.data, auditId])

  useEffect(() => {
    if (versions.data?.length) setVersionId(versions.data[0].id)
  }, [versions.data])

  if (state.loading) return <LoadingBlock rows={4} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { business, audits, reports } = state.data ?? { business: null, audits: [], reports: [] }

  const generate = async (format: 'pdf' | 'xlsx') => {
    const audit = audits.find((entry) => entry.id === auditId)
    const version = (versions.data ?? []).find((entry) => entry.id === versionId)
    if (!business || !audit || !version) {
      toast.error('Choose an audit and a version first.')
      return
    }
    setBusy(format)
    try {
      const [findings, actionItems, allVersions] = await Promise.all([
        repo.listFindings(version.id),
        repo.listActionItems(business.id),
        repo.listVersions(audit.id),
      ])
      const data = {
        business,
        audit,
        version,
        previous: allVersions.find((entry) => entry.version === version.version - 1) ?? null,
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
      toast.success('Report downloaded')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not generate the report.')
    } finally {
      setBusy(null)
    }
  }

  const columns: Column<ReportRecord>[] = [
    { key: 'type', header: 'Report', render: (report) => <span className="font-medium text-ink">{REPORT_TYPE_LABELS[report.type]}</span> },
    { key: 'format', header: 'Format', render: (report) => <span className="text-meta uppercase">{report.format}</span> },
    { key: 'when', header: 'Generated', align: 'right', render: (report) => <span className="text-micro text-muted">{formatDateTime(report.createdAt)}</span> },
  ]

  return (
    <div>
      <PageHeader title="Reports" description="Download the assessment as a PDF or Excel workbook." />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader title="Download a report" />
          <CardBody className="flex flex-col gap-4">
            <Field label="Audit" htmlFor="client-report-audit">
              <Select id="client-report-audit" value={auditId} onChange={(event) => setAuditId(event.target.value)}>
                {audits.map((audit) => (
                  <option key={audit.id} value={audit.id}>
                    {audit.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Version" htmlFor="client-report-version">
              <Select id="client-report-version" value={versionId} onChange={(event) => setVersionId(event.target.value)}>
                {(versions.data ?? []).map((version) => (
                  <option key={version.id} value={version.id}>
                    v{version.version} · health {version.scores.healthScore ?? '—'}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Report" htmlFor="client-report-type">
              <Select id="client-report-type" value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)}>
                {Object.entries(REPORT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button icon={<FileText size={16} aria-hidden />} loading={busy === 'pdf'} onClick={() => void generate('pdf')}>
                Download PDF
              </Button>
              <Button variant="secondary" icon={<FileSpreadsheet size={16} aria-hidden />} loading={busy === 'xlsx'} onClick={() => void generate('xlsx')}>
                Download Excel
              </Button>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your downloads" description="A record of reports generated for your business." />
          {reports.length === 0 ? (
            <EmptyState title="No reports yet" description="Generated reports are listed here." />
          ) : (
            <DataTable columns={columns} rows={reports} rowKey={(report) => report.id} />
          )}
        </Card>
      </div>
    </div>
  )
}
