import type { BusinessDocument, DocumentExtractionStatus } from './types'

/**
 * Document text extraction.
 *
 * Uploaded files are not just stored: the text inside them is pulled out in the
 * browser and kept with the document, so a company profile or a campaign report
 * becomes something the consultant can quote as evidence and the analysis provider
 * can read. Extraction happens on the client, so no file leaves the browser for a
 * third-party parser and no key is needed.
 *
 * What each format gives:
 *  - PDF: text layer, page by page (pdf.js). A scanned PDF has no text layer; it is
 *    reported as empty rather than guessed at.
 *  - DOCX: body text (mammoth).
 *  - XLSX/CSV: cell text, sheet by sheet.
 *  - TXT/MD/JSON/HTML: read as text.
 *  - Images and legacy .doc/.xls: no extraction. The document is still stored, and the
 *    UI says why there is no text instead of pretending.
 */

export const MAX_EXTRACTED_CHARS = 80_000
const MAX_PDF_PAGES = 60

export interface ExtractionResult {
  text: string
  status: DocumentExtractionStatus
  note: string
}

/** Collapse control characters and runaway whitespace, and cap the stored length. */
export function normaliseExtractedText(input: string): string {
  const cleaned = input
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleaned.length > MAX_EXTRACTED_CHARS ? `${cleaned.slice(0, MAX_EXTRACTED_CHARS)}\n\n[truncated]` : cleaned
}

export function extractedChars(document: Pick<BusinessDocument, 'extractedText'>): number {
  return document.extractedText?.length ?? 0
}

/** A short, citable excerpt: the first whole sentences up to `limit` characters. */
export function excerptFrom(text: string, limit = 400): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= limit) return clean
  const window = clean.slice(0, limit)
  const stop = Math.max(window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! '))
  if (stop > limit * 0.5) return window.slice(0, stop + 1)
  return `${window.trimEnd()}…`
}

/** The reference a finding carries when its evidence came from a document. */
export function documentEvidenceReference(document: Pick<BusinessDocument, 'filename'>): string {
  return `${document.filename} (extracted text)`
}

const extension = (name: string): string => name.toLowerCase().split('.').pop() ?? ''

const htmlToText = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')

async function extractPdf(file: File): Promise<ExtractionResult> {
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  GlobalWorkerOptions.workerSrc = worker.default
  const data = new Uint8Array(await file.arrayBuffer())
  const pdf = await getDocument({ data }).promise
  const pages: string[] = []
  const total = Math.min(pdf.numPages, MAX_PDF_PAGES)
  for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    pages.push(text)
    page.cleanup()
  }
  const joined = normaliseExtractedText(pages.join('\n\n'))
  if (!joined) {
    return {
      text: '',
      status: 'empty',
      note: `No text layer in ${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'}. The file is probably a scan or an image export.`,
    }
  }
  const truncated = pdf.numPages > total ? ` (first ${total} of ${pdf.numPages} pages)` : ''
  return { text: joined, status: 'extracted', note: `${total} page${total === 1 ? '' : 's'} read${truncated}.` }
}

async function extractDocx(file: File): Promise<ExtractionResult> {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  const text = normaliseExtractedText(result.value ?? '')
  if (!text) return { text: '', status: 'empty', note: 'The document has no readable body text.' }
  return { text, status: 'extracted', note: 'Word document body text read.' }
}

async function extractWorkbook(file: File): Promise<ExtractionResult> {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  const lines: string[] = []
  workbook.eachSheet((sheet) => {
    lines.push(`# ${sheet.name}`)
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = []
      row.eachCell({ includeEmpty: false }, (cell) => {
        const value = cell.value
        if (value === null || value === undefined) return
        if (typeof value === 'object' && 'text' in value && typeof value.text === 'string') cells.push(value.text)
        else if (typeof value === 'object' && 'result' in value) cells.push(String((value as { result: unknown }).result ?? ''))
        else if (typeof value === 'object' && 'richText' in value) {
          const rich = (value as { richText: { text: string }[] }).richText
          cells.push(rich.map((part) => part.text).join(''))
        } else cells.push(String(value))
      })
      const line = cells.join(' | ').trim()
      if (line) lines.push(line)
    })
  })
  const text = normaliseExtractedText(lines.join('\n'))
  if (!text) return { text: '', status: 'empty', note: 'The workbook has no filled cells.' }
  return { text, status: 'extracted', note: `${workbook.worksheets.length} sheet${workbook.worksheets.length === 1 ? '' : 's'} read.` }
}

export async function extractDocumentText(file: File): Promise<ExtractionResult> {
  const ext = extension(file.name)
  const type = (file.type || '').toLowerCase()
  try {
    if (type === 'application/pdf' || ext === 'pdf') return await extractPdf(file)
    if (ext === 'docx' || type.includes('wordprocessingml')) return await extractDocx(file)
    if (ext === 'xlsx' || type.includes('spreadsheetml')) return await extractWorkbook(file)
    if (ext === 'csv' || type === 'text/csv') {
      const text = normaliseExtractedText(await file.text())
      return text
        ? { text, status: 'extracted', note: 'CSV rows read.' }
        : { text: '', status: 'empty', note: 'The file is empty.' }
    }
    if (['txt', 'md', 'markdown', 'json', 'log', 'rtf'].includes(ext) || type.startsWith('text/')) {
      const raw = await file.text()
      const text = normaliseExtractedText(ext === 'rtf' ? raw.replace(/\\[a-z]+\d* ?/gi, ' ').replace(/[{}]/g, '') : raw)
      return text
        ? { text, status: 'extracted', note: 'Plain text read.' }
        : { text: '', status: 'empty', note: 'The file is empty.' }
    }
    if (ext === 'html' || ext === 'htm' || type === 'text/html') {
      const text = normaliseExtractedText(htmlToText(await file.text()))
      return text
        ? { text, status: 'extracted', note: 'Page text read, markup removed.' }
        : { text: '', status: 'empty', note: 'The page has no visible text.' }
    }
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'].includes(ext) || type.startsWith('image/')) {
      return {
        text: '',
        status: 'unsupported',
        note: 'Images have no text layer. The file is stored; add a note describing what it shows.',
      }
    }
    if (['doc', 'xls', 'ppt'].includes(ext)) {
      return {
        text: '',
        status: 'unsupported',
        note: 'Legacy Office format. Re-save it as DOCX, XLSX or PDF to make its text usable.',
      }
    }
    return { text: '', status: 'unsupported', note: 'This file type has no text to extract.' }
  } catch (cause) {
    return {
      text: '',
      status: 'failed',
      note: cause instanceof Error ? `Could not read the file: ${cause.message}` : 'Could not read the file.',
    }
  }
}

export const EXTRACTION_LABELS: Record<DocumentExtractionStatus, string> = {
  none: 'Not read yet',
  extracted: 'Text extracted',
  empty: 'No text found',
  unsupported: 'No text to extract',
  failed: 'Extraction failed',
}
