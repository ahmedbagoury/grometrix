import { jsPDF } from 'jspdf'
import {
  BRAND_LINE,
  incompleteLine,
  evidenceLabel,
  modelSummary,
  pageFor,
  readingIncomplete,
  scanCounts,
  type SharedScan,
} from '@/domain/scan'
import {
  checkStatus,
  readActions,
  splitLimits,
  summarise,
  uniqueScreenshots,
  type Finding,
} from './reportModel'

const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 18
const CONTENT_W = PAGE_W - MARGIN * 2
const BOTTOM = PAGE_H - 20

const ink: [number, number, number] = [23, 33, 43]
const muted: [number, number, number] = [107, 114, 128]
const line: [number, number, number] = [226, 228, 232]

const statusWord: Record<string, string> = {
  critical: 'Critical',
  'needs-improvement': 'Needs improvement',
  good: 'Good',
  opportunity: 'Opportunity',
  unknown: 'Not known',
}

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
 * The report as a PDF file: the same sections, the same structure and the same
 * screenshots as the shared page, so the client keeps a copy that matches what
 * they read.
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

  const label = (text: string) => {
    ensure(6)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...muted)
    doc.text(text.toUpperCase(), MARGIN, y)
    y += 4
  }

  const heading = (text: string, sub?: string) => {
    ensure(18)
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
    const width = CONTENT_W * 0.68
    const height = (image.h / image.w) * width
    const capped = Math.min(height, 84)
    // Use the room that is left instead of pushing a whole image to a fresh
    // page, unless what is left is too small to read.
    if (BOTTOM - y - 14 < 30) {
      doc.addPage()
      y = MARGIN
    }
    const drawH = Math.min(capped, BOTTOM - y - 14)
    const drawW = (drawH / height) * width
    doc.addImage(image.data, 'JPEG', MARGIN, y, drawW, drawH)
    y += drawH + 2
    paragraph(`Screenshot of ${evidenceLabel(url)}`, 8, muted, 2)
  }

  const findingBlock = async (finding: Finding, number: number, seen: Set<string>, repeatOf: number | null) => {
    ensure(30)
    paragraph(`${number}. ${finding.title}`, 11.5, ink, 1.2, 'bold', true)
    paragraph(
      `${statusWord[finding.status]}${finding.priority !== 'none' ? ` · Priority: ${finding.priority}` : ''}`,
      8.5,
      muted,
      1.6,
    )
    label('What we observed')
    paragraph(finding.observed, 10, ink, 1.2)
    if (finding.impact) {
      label('Why it matters')
      paragraph(finding.impact, 10, ink, 1.2)
    }
    label('Evidence')
    source(finding.sourceUrl, finding.quote)
    if (finding.alsoSeenAt && finding.alsoSeenAt.length > 0) {
      paragraph(`Also seen on ${finding.alsoSeenAt.join(', ')}`, 8.5, muted, 1.2)
    }
    if (repeatOf !== null) {
      paragraph(`The page behind this finding is shown at finding ${repeatOf}.`, 8.5, muted, 1.2)
    } else {
      await shot(finding.sourceUrl, seen)
    }
    if (finding.closes) {
      label('What closes it')
      paragraph(finding.closes, 10, ink, 1.2)
    }
    if (finding.service) paragraph(`Expertise needed: ${finding.service}`, 8.5, muted, 2.4)
    rule()
  }

  const summary = summarise(report)
  const counts = scanCounts(report)
  const { findings, limits } = splitLimits(report)
  const actions = readActions(report)
  const seen = uniqueScreenshots(findings)
  const shotSeen = new Set<string>()

  // Cover
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...muted)
  doc.text('REPORT', MARGIN, y)
  y += 7
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...ink)
  for (const lineText of doc.splitTextToSize(scan.businessName, CONTENT_W) as string[]) {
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

  // A report whose written reading failed is marked on the cover, in the PDF a
  // client may keep and forward, so it can never pass for a finished one.
  if (readingIncomplete(report)) {
    const lines = doc.splitTextToSize(incompleteLine(report), CONTENT_W - 10) as string[]
    const boxH = 13 + lines.length * 4.6
    doc.setDrawColor(217, 87, 87)
    doc.setLineWidth(0.9)
    doc.roundedRect(MARGIN, y - 4, CONTENT_W, boxH, 2, 2)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(217, 87, 87)
    doc.text('INCOMPLETE SCAN', MARGIN + 5, y + 3)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...ink)
    let boxY = y + 9
    for (const textLine of lines) {
      doc.text(textLine, MARGIN + 5, boxY)
      boxY += 4.6
    }
    y += boxH + 4
  }

  // The situation in half a minute
  heading('The situation in half a minute', 'Counts and the first three moves, read from the findings below.')
  paragraph(report.business.whatItIs || 'Not known from the site.')
  paragraph(`Who it is for: ${report.business.audience || 'not known from the site'}`, 9.5, muted, 2)
  paragraph(
    `${summary.critical} critical · ${summary.improvements} need improvement · ${summary.opportunities} opportunities · ${summary.positive} checks passing`,
    10,
    ink,
    1.2,
  )
  paragraph(
    `${counts.passing} of ${report.checks.length} checks pass, ${counts.failing} are broken${
      counts.unknown > 0 ? `, ${counts.unknown} could not be read` : ''
    }.`,
    10,
    ink,
    1.6,
  )
  const critical = findings.filter((finding) => finding.status === 'critical')
  if (critical.length > 0) paragraph(`Most serious: ${critical[0].title}.`, 10, ink, 1.6)
  if (summary.top.length > 0) {
    label('First three moves')
    for (const step of summary.top) {
      paragraph(`${step.order}. ${step.text}`, 10, ink, 1.2, 'normal', true)
    }
  }
  if (report.model.used) paragraph(modelSummary(report), 8.5, muted, 2)
  rule()

  // Findings, grouped by the expertise each one needs
  heading('Findings', 'Grouped by the expertise each one needs. Every finding names the page it came from.')
  const groups = new Map<string, { finding: Finding; number: number }[]>()
  findings.forEach((finding, index) => {
    const key = finding.service || 'Site, content and clarity'
    const list = groups.get(key) ?? []
    list.push({ finding, number: index + 1 })
    groups.set(key, list)
  })
  for (const [title, items] of groups) {
    heading(title)
    for (const item of items) {
      const drawnAt = item.finding.sourceUrl ? seen.get(item.finding.sourceUrl) : undefined
      const repeatOf = drawnAt !== undefined && drawnAt !== item.number ? drawnAt : null
      await findingBlock(item.finding, item.number, shotSeen, repeatOf)
    }
  }

  // Actions
  heading('What to do, in this order', 'One step per line. Nothing here needs a decision first.')
  for (const action of actions) {
    paragraph(`${action.order}. ${action.text}`, 10.5, ink, 0.8, 'normal', true)
    if (action.band) paragraph(action.band, 8, muted, 0.8)
    source(action.sourceUrl)
  }

  // Limits
  if (limits.length > 0) {
    heading('What this reading does not cover', 'Limits of this scan, not faults in the business.')
    for (const limit of limits) {
      paragraph(`${statusWord.unknown}: ${limit.observed}`, 9.5, ink, 1.2)
    }
  }

  // Method
  heading('How this was read', 'Every check, including the ones that passed, so the report can be argued with.')
  for (const check of report.checks) {
    paragraph(`${check.label}: ${check.detail} (${statusWord[checkStatus[check.state]]})`, 9.5, ink, 1)
  }
  paragraph('Pages read', 9.5, ink, 1, 'bold')
  for (const page of report.pages) {
    paragraph(
      `${evidenceLabel(page.url)} · ${page.status ?? 'no response'} · ${page.words} words${
        page.screenshotUrl ? '' : ' · screenshot did not render'
      }`,
      8.5,
      muted,
      0.6,
    )
  }

  const total = doc.getNumberOfPages()
  // A page printed on its own still says who wrote it, when it was read and
  // which page of which report it is. The brand stays on one line.
  const readOn = new Date(scan.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  for (let index = 1; index <= total; index += 1) {
    doc.setPage(index)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...muted)
    doc.text(BRAND_LINE, MARGIN, PAGE_H - 9)
    doc.text(readOn, PAGE_W / 2, PAGE_H - 9, { align: 'center' })
    doc.text(`page ${index} of ${total}`, PAGE_W - MARGIN, PAGE_H - 9, { align: 'right' })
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
