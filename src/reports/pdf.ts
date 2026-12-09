import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { CATEGORY_MAP, EFFORT_LABELS, EVIDENCE_LABELS, PRIORITY_LABELS, REPORT_TYPE_LABELS } from '@/domain/constants'
import { formatDate } from '@/domain/format'
import type { ReportData } from './types'
import type { ReportType } from '@/domain/types'

const INK: [number, number, number] = [17, 19, 24]
const MUTED: [number, number, number] = [119, 127, 137]
const LINE: [number, number, number] = [228, 231, 226]
const DARK: [number, number, number] = [32, 36, 43]

interface LastTable {
  lastAutoTable: { finalY: number }
}

export function buildPdf(data: ReportData, type: ReportType): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 48
  const contentWidth = pageWidth - margin * 2

  const header = (title: string) => {
    doc.setFillColor(...DARK)
    doc.rect(0, 0, pageWidth, 74, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.text('GROMETRIX', margin, 34)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.text('Measure Better. Grow Smarter.', margin, 50)
    doc.setFontSize(10)
    doc.text(title, pageWidth - margin, 34, { align: 'right' })
    doc.setFontSize(8)
    doc.text(formatDate(data.generatedAt), pageWidth - margin, 50, { align: 'right' })
    doc.setTextColor(...INK)
  }

  const footer = () => {
    const pages = doc.getNumberOfPages()
    for (let page = 1; page <= pages; page += 1) {
      doc.setPage(page)
      doc.setDrawColor(...LINE)
      doc.line(margin, 780, pageWidth - margin, 780)
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(`${data.business.name} · ${REPORT_TYPE_LABELS[type]}`, margin, 794)
      doc.text(`Page ${page} of ${pages}`, pageWidth - margin, 794, { align: 'right' })
      if (data.isDemo) doc.text('Demo data - not a real client assessment', margin, 806)
    }
    doc.setTextColor(...INK)
  }

  header(REPORT_TYPE_LABELS[type])

  let cursorY = 104
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text(data.audit.title, margin, cursorY)
  cursorY += 18
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...MUTED)
  doc.text(
    `${data.business.name} · ${data.business.industry || 'Industry not set'} · Version ${data.version.version}`,
    margin,
    cursorY,
  )
  doc.setTextColor(...INK)
  cursorY += 28

  const scoreCards: [string, string][] = [
    ['Business Health Score', data.version.scores.healthScore === null ? 'Not scored' : `${data.version.scores.healthScore}/100`],
    ['Data Coverage', `${data.version.scores.coverage}%`],
    ['Assessment Confidence', `${data.version.scores.confidence}%`],
  ]
  const cardWidth = (contentWidth - 16) / 3
  scoreCards.forEach(([label, value], index) => {
    const x = margin + index * (cardWidth + 8)
    doc.setDrawColor(...LINE)
    doc.roundedRect(x, cursorY, cardWidth, 58, 8, 8)
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text(label.toUpperCase(), x + 12, cursorY + 18)
    doc.setFontSize(18)
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.text(value, x + 12, cursorY + 42)
    doc.setFont('helvetica', 'normal')
  })
  cursorY += 76

  if (type === 'executive_summary') {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Executive summary', margin, cursorY)
    autoTable(doc, {
      startY: cursorY + 8,
      margin: { left: margin, right: margin },
      theme: 'plain',
      styles: { fontSize: 10, textColor: INK, cellPadding: 2 },
      body: [[data.audit.summary || 'No scope note was recorded for this audit.']],
    })
    cursorY = (doc as unknown as LastTable).lastAutoTable.finalY + 18

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Category scores', margin, cursorY)
    autoTable(doc, {
      startY: cursorY + 8,
      margin: { left: margin, right: margin },
      head: [['Category', 'Weight', 'Score', 'Assessed criteria']],
      body: data.version.scores.categories
        .filter((category) => category.state !== 'not_selected')
        .map((category) => [
          category.label,
          `${category.weight}%`,
          category.state === 'insufficient_data' ? 'Insufficient data' : (category.score?.toString() ?? '—'),
          `${category.assessed}/${category.total}`,
        ]),
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: DARK, textColor: 255, fontSize: 9 },
      alternateRowStyles: { fillColor: [249, 250, 247] },
      theme: 'grid',
    })
    cursorY = (doc as unknown as LastTable).lastAutoTable.finalY + 18

    const topFindings = data.findings.filter((finding) => finding.priority === 'critical' || finding.priority === 'high')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Priority findings', margin, cursorY)
    autoTable(doc, {
      startY: cursorY + 8,
      margin: { left: margin, right: margin },
      head: [['Finding', 'Priority', 'Impact']],
      body: topFindings.map((finding) => [finding.title, PRIORITY_LABELS[finding.priority], finding.impact]),
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: DARK, textColor: 255, fontSize: 9 },
      theme: 'grid',
    })
    footer()
    return doc
  }

  if (type === 'detailed_audit') {
    const categories = [...new Set(data.findings.map((finding) => finding.category))]
    categories.forEach((categoryKey) => {
      const category = CATEGORY_MAP[categoryKey]
      const categoryFindings = data.findings.filter((finding) => finding.category === categoryKey)
      if (categoryFindings.length === 0) return
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(13)
      doc.text(category.label, margin, cursorY)
      cursorY += 6
      autoTable(doc, {
        startY: cursorY + 4,
        margin: { left: margin, right: margin },
        head: [['Finding', 'Priority', 'Evidence source', 'Effort']],
        body: categoryFindings.map((finding) => [
          finding.title,
          PRIORITY_LABELS[finding.priority],
          EVIDENCE_LABELS[finding.evidenceSource],
          EFFORT_LABELS[finding.effort],
        ]),
        styles: { fontSize: 9, cellPadding: 4 },
        headStyles: { fillColor: DARK, textColor: 255, fontSize: 9 },
        theme: 'grid',
      })
      cursorY = (doc as unknown as LastTable).lastAutoTable.finalY + 14

      categoryFindings.forEach((finding) => {
        if (cursorY > 660) {
          doc.addPage()
          header(REPORT_TYPE_LABELS[type])
          cursorY = 100
        }
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)
        doc.text(finding.title, margin, cursorY)
        cursorY += 12
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(...MUTED)
        doc.text(
          `${PRIORITY_LABELS[finding.priority]} · ${EVIDENCE_LABELS[finding.evidenceSource]}${
            finding.evidenceReference ? ` · ${finding.evidenceReference}` : ''
          }`,
          margin,
          cursorY,
        )
        cursorY += 12
        doc.setTextColor(...INK)
        const blocks: [string, string][] = [
          ['Problem', finding.problem],
          ['Evidence', finding.evidence || 'No evidence recorded.'],
          ['Why it matters', finding.impact],
          ['Recommended action', finding.recommendation],
          ['Expected impact', finding.expectedImpact],
        ]
        blocks.forEach(([label, text]) => {
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(8)
          doc.text(label.toUpperCase(), margin, cursorY)
          cursorY += 10
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(9)
          const lines = doc.splitTextToSize(text, contentWidth) as string[]
          lines.forEach((line) => {
            if (cursorY > 740) {
              doc.addPage()
              header(REPORT_TYPE_LABELS[type])
              cursorY = 100
            }
            doc.text(line, margin, cursorY)
            cursorY += 11
          })
          cursorY += 4
        })
        cursorY += 10
      })
      cursorY += 6
    })
    footer()
    return doc
  }

  const horizons: [30 | 60 | 90, string][] = [
    [30, 'First 30 days'],
    [60, 'Days 31-60'],
    [90, 'Days 61-90'],
  ]
  horizons.forEach(([horizon, label]) => {
    const items = data.actionItems.filter((item) => item.horizon === horizon)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.text(label, margin, cursorY)
    if (items.length === 0) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(...MUTED)
      doc.text('No actions planned for this window.', margin, cursorY + 16)
      doc.setTextColor(...INK)
      cursorY += 34
      return
    }
    autoTable(doc, {
      startY: cursorY + 6,
      margin: { left: margin, right: margin },
      head: [['Action', 'Priority', 'Owner', 'Due', 'Status']],
      body: items.map((item) => [
        item.title,
        PRIORITY_LABELS[item.priority],
        item.owner || '—',
        item.dueDate || '—',
        item.status.replace('_', ' '),
      ]),
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: DARK, textColor: 255, fontSize: 9 },
      alternateRowStyles: { fillColor: [249, 250, 247] },
      theme: 'grid',
    })
    cursorY = (doc as unknown as LastTable).lastAutoTable.finalY + 20
  })

  footer()
  return doc
}

export function downloadPdf(data: ReportData, type: ReportType): void {
  const doc = buildPdf(data, type)
  const safeName = `${data.business.name}-${type}`.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()
  doc.save(`grometrix-${safeName}-v${data.version.version}.pdf`)
}
