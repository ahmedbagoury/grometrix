import type { ReportData } from './types'
import { ACTION_STATUS_LABELS, EFFORT_LABELS, EVIDENCE_LABELS, FINDING_STATUS_LABELS, PRIORITY_LABELS } from '@/domain/constants'
import { formatDate } from '@/domain/format'

/** Excel export. ExcelJS is imported on demand so it stays out of the main bundle. */
export async function downloadExcel(data: ReportData): Promise<void> {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'GROMETRIX'
  workbook.created = new Date(data.generatedAt)

  const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF20242B' } } as const
  const headerFont = { bold: true, color: { argb: 'FFFFFFFF' } } as const

  const styleHeader = (row: import('exceljs').Row) => {
    row.eachCell((cell) => {
      cell.fill = headerFill
      cell.font = headerFont
      cell.alignment = { vertical: 'middle' }
    })
  }

  const summary = workbook.addWorksheet('Summary')
  summary.columns = [
    { header: 'Field', key: 'field', width: 30 },
    { header: 'Value', key: 'value', width: 70 },
  ]
  styleHeader(summary.getRow(1))
  summary.addRows([
    { field: 'Business', value: data.business.name },
    { field: 'Industry', value: data.business.industry },
    { field: 'Audit', value: data.audit.title },
    { field: 'Audit version', value: `v${data.version.version}` },
    { field: 'Version date', value: formatDate(data.version.createdAt) },
    { field: 'Business Health Score', value: data.version.scores.healthScore ?? 'Not scored' },
    { field: 'Data Coverage (%)', value: data.version.scores.coverage },
    { field: 'Assessment Confidence (%)', value: data.version.scores.confidence },
    { field: 'Criteria assessed', value: `${data.version.scores.assessedCriteria}/${data.version.scores.totalCriteria}` },
    { field: 'Findings', value: data.version.scores.findingsCount },
    { field: 'Scope note', value: data.audit.summary },
    { field: 'Generated', value: formatDate(data.generatedAt) },
    { field: 'Data source', value: data.isDemo ? 'DEMO DATA - not a real client assessment' : 'Live platform data' },
  ])
  summary.getColumn('value').alignment = { wrapText: true, vertical: 'top' }

  const categories = workbook.addWorksheet('Category scores')
  categories.columns = [
    { header: 'Category', key: 'category', width: 34 },
    { header: 'Weight (%)', key: 'weight', width: 12 },
    { header: 'Score', key: 'score', width: 12 },
    { header: 'Assessed criteria', key: 'assessed', width: 18 },
    { header: 'Total criteria', key: 'total', width: 14 },
    { header: 'State', key: 'state', width: 20 },
  ]
  styleHeader(categories.getRow(1))
  data.version.scores.categories
    .filter((category) => category.state !== 'not_selected')
    .forEach((category) =>
      categories.addRow({
        category: category.label,
        weight: category.weight,
        score: category.score ?? '—',
        assessed: category.assessed,
        total: category.total,
        state: category.state.replace('_', ' '),
      }),
    )

  const findings = workbook.addWorksheet('Findings')
  findings.columns = [
    { header: 'Title', key: 'title', width: 40 },
    { header: 'Category', key: 'category', width: 22 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Status', key: 'status', width: 20 },
    { header: 'Evidence source', key: 'evidenceSource', width: 18 },
    { header: 'Evidence reference', key: 'reference', width: 30 },
    { header: 'Problem', key: 'problem', width: 50 },
    { header: 'Evidence', key: 'evidence', width: 50 },
    { header: 'Impact', key: 'impact', width: 40 },
    { header: 'Recommendation', key: 'recommendation', width: 50 },
    { header: 'Effort', key: 'effort', width: 14 },
    { header: 'Expected impact', key: 'expectedImpact', width: 40 },
    { header: 'Service', key: 'service', width: 24 },
  ]
  styleHeader(findings.getRow(1))
  data.findings.forEach((finding) =>
    findings.addRow({
      title: finding.title,
      category: finding.category,
      priority: PRIORITY_LABELS[finding.priority],
      status: FINDING_STATUS_LABELS[finding.status],
      evidenceSource: EVIDENCE_LABELS[finding.evidenceSource],
      reference: finding.evidenceReference,
      problem: finding.problem,
      evidence: finding.evidence,
      impact: finding.impact,
      recommendation: finding.recommendation,
      effort: EFFORT_LABELS[finding.effort],
      expectedImpact: finding.expectedImpact,
      service: finding.service,
    }),
  )
  findings.eachRow((row, index) => {
    if (index === 1) return
    row.alignment = { wrapText: true, vertical: 'top' }
  })

  const actions = workbook.addWorksheet('Action plan')
  actions.columns = [
    { header: 'Action', key: 'title', width: 44 },
    { header: 'Horizon', key: 'horizon', width: 10 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Owner', key: 'owner', width: 22 },
    { header: 'Due date', key: 'due', width: 14 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Effort', key: 'effort', width: 14 },
    { header: 'Expected impact', key: 'impact', width: 44 },
  ]
  styleHeader(actions.getRow(1))
  data.actionItems.forEach((item) =>
    actions.addRow({
      title: item.title,
      horizon: `${item.horizon} days`,
      priority: PRIORITY_LABELS[item.priority],
      owner: item.owner,
      due: item.dueDate,
      status: ACTION_STATUS_LABELS[item.status],
      effort: EFFORT_LABELS[item.effort],
      impact: item.expectedImpact,
    }),
  )

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  const safeName = `${data.business.name}-audit`.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()
  anchor.href = url
  anchor.download = `grometrix-${safeName}-v${data.version.version}.xlsx`
  anchor.click()
  URL.revokeObjectURL(url)
}
