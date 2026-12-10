import { jsPDF } from 'jspdf'
import { evidenceLabel, modelSummary, pageFor, scanCounts, type SharedScan } from '@/domain/scan'

const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 18
const CONTENT_W = PAGE_W - MARGIN * 2
const BOTTOM = PAGE_H - 20

const ink: [number, number, number] = [23, 33, 43]
const muted: [number, number, number] = [107, 114, 128]
const line: [number, number, number] = [226, 228, 232]

/** Turn one remote screenshot into a JPEG data URL the PDF can hold. */
async function shotData(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const response = await fetch(url, { mode: 'cors' })
    if (!response.ok) return null
    const blob = await response.blob()
    const bitmap = await createImageBitmap(blob)
    const width = Math.min(900, bitmap.width)
    const height = Math.round((bitmap.height / bitmap.width) * width)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return null
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    return { data: canvas.toDataURL('image/jpeg', 0.82), w: width, h: height }
  } catch {
    return null
  }
}

/**
 * The report as a PDF file: the same sections and the same screenshots as the
 * shared page, so the client can keep a copy without printing anything.
 */
export async function buildReportPdf(scan: SharedScan): Promise<Blob> {
  const report = scan.report
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = MARGIN

  const ensure = (needed: number) => {
    if (y + needed > BOTTOM) {
      doc.addPage()
      y = MARGIN
    }
  }

  const paragraph = (
    text: string,
    size = 10.5,
    color = ink,
    gap = 1.6,
    style: 'normal' | 'bold' = 'normal',
    keepTogether = false,
  ) => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
    const lines = doc.splitTextToSize(text, CONTENT_W) as string[]
    const step = size * 0.52
    // A numbered point that would break mid-sentence moves to the next page instead.
    if (keepTogether && lines.length * step + gap < BOTTOM - MARGIN && y + lines.length * step + gap > BOTTOM) {
      doc.addPage()
      y = MARGIN
    }
    for (const piece of lines) {
      ensure(step + gap)
      doc.text(piece, MARGIN, y)
      y += step
    }
    y += gap
  }

  const heading = (text: string, sub?: string) => {
    ensure(16)
    y += 4
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...ink)
    doc.text(text, MARGIN, y)
    y += 6
    if (sub) paragraph(sub, 9, muted, 2)
  }

  const rule = () => {
    doc.setDrawColor(...line)
    doc.setLineWidth(0.2)
    doc.line(MARGIN, y, PAGE_W - MARGIN, y)
    y += 4
  }

  const source = (url: string | null, quote?: string) => {
    const parts: string[] = []
    if (url) parts.push(evidenceLabel(url))
    if (quote) parts.push(`"${quote}"`)
    if (parts.length === 0) return
    paragraph(parts.join(' · '), 8.5, muted, 1.2)
  }

  const shot = async (url: string | null, seen: Set<string>) => {
    if (!url) return
    const page = pageFor(report, url)
    if (!page || !page.screenshotUrl) return
    if (seen.has(url)) return
    seen.add(url)
    const image = await shotData(page.screenshotUrl)
    if (!image) {
      paragraph(`The screenshot of ${evidenceLabel(url)} did not render.`, 8.5, muted, 2)
      return
    }
    const width = CONTENT_W * 0.72
    const height = (image.h / image.w) * width
    const capped = Math.min(height, 95)
    const drawW = (capped / height) * width
    ensure(capped + 8)
    doc.addImage(image.data, 'JPEG', MARGIN, y, drawW, capped)
    y += capped + 2
    paragraph(`Screenshot of ${evidenceLabel(url)}`, 8, muted, 2)
  }

  // Cover
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...muted)
  doc.text('REPORT', MARGIN, y)
  y += 7
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...ink)
  const titleLines = doc.splitTextToSize(scan.businessName, CONTENT_W) as string[]
  for (const lineText of titleLines) {
    doc.text(lineText, MARGIN, y)
    y += 9
  }
  y += 1
  paragraph(
    `Read from ${evidenceLabel(report.finalUrl || scan.url)} on ${new Date(scan.createdAt).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}.`,
    9.5,
    muted,
    2,
  )
  const counts = scanCounts(report)
  paragraph(
    `${counts.pages} pages read · ${counts.failing} broken · ${counts.passing} fine · ${counts.unknown} not known`,
    9,
    muted,
    2,
  )
  rule()

  // What this business is
  heading('What this business is', 'In its own words where the site has them.')
  paragraph(report.business.whatItIs)
  paragraph('Who it is for', 9.5, ink, 0.8, 'bold')
  paragraph(report.business.audience)
  paragraph(modelSummary(report), 8.5, muted, 2)

  // Buyer view
  heading('What a buyer sees in the first ten minutes', 'In the order a buyer meets it, each point with the page it came from.')
  const seenBuyer = new Set<string>()
  for (const [index, point] of report.buyerView.entries()) {
    paragraph(`${index + 1}. ${point.text}`, 10.5, ink, 1.6, 'normal', true)
    source(point.sourceUrl, point.quote)
    await shot(point.sourceUrl, seenBuyer)
  }

  // Gaps
  heading('The gaps, and what closes each one', 'One gap per line, with the page that shows it.')
  const seenGaps = new Set<string>()
  if (report.gaps.length === 0) {
    paragraph('No gap was found in what could be read. That is not the same as a clean site.')
  }
  for (const [index, gap] of report.gaps.entries()) {
    paragraph(`${index + 1}. ${gap.gap}`, 10.5, ink, 1.6, 'normal', true)
    paragraph(`What closes it: ${gap.closes}`, 10, ink, 1)
    source(gap.sourceUrl, gap.quote)
    await shot(gap.sourceUrl, seenGaps)
  }

  // Actions
  heading('What to do, in this order', 'One step per line. Nothing here needs a decision first.')
  for (const action of report.actions) {
    paragraph(`${action.order}. ${action.text}`, 10.5, ink, 1.6, 'normal', true)
    source(action.sourceUrl)
  }

  // Method
  heading('How this was read', 'Every check, including the ones that passed, so the report can be argued with.')
  for (const check of report.checks) {
    const label = check.state === 'pass' ? 'Fine' : check.state === 'fail' ? 'Broken' : 'Not known'
    paragraph(`${check.label}: ${check.detail} (${label})`, 9.5, ink, 1)
  }
  paragraph('Pages read', 9.5, ink, 1, 'bold')
  for (const page of report.pages) {
    paragraph(`${evidenceLabel(page.url)} · ${page.status ?? 'no response'} · ${page.words} words`, 8.5, muted, 0.6)
  }

  // Page numbers
  const total = doc.getNumberOfPages()
  for (let index = 1; index <= total; index += 1) {
    doc.setPage(index)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...muted)
    doc.text(`${scan.businessName} · page ${index} of ${total}`, MARGIN, PAGE_H - 10)
  }

  return doc.output('blob')
}

/** File name a client can keep: the business, in lower case with dashes. */
export function pdfFileName(businessName: string): string {
  const slug = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'report'}-report.pdf`
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
