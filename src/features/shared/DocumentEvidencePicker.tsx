import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { useRepository } from '@/app/session'
import type { BusinessDocument } from '@/domain/types'
import { excerptFrom } from '@/domain/extract'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/States'

interface Candidate {
  documentId: string
  filename: string
  text: string
}

/**
 * Evidence straight from an uploaded document. Paragraphs from the text extracted at
 * upload time are searchable, and picking one inserts the excerpt into the finding
 * with the file named as its source. Nothing is quoted that the file did not contain.
 */
export function DocumentEvidencePicker({
  open,
  businessId,
  onClose,
  onPick,
}: {
  open: boolean
  businessId: string | null | undefined
  onClose: () => void
  onPick: (excerpt: string, reference: string) => void
}) {
  const repo = useRepository()
  const [documents, setDocuments] = useState<BusinessDocument[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open || !businessId) return
    let cancelled = false
    setLoading(true)
    repo
      .listDocuments(businessId)
      .then((rows) => {
        if (!cancelled) setDocuments(rows)
      })
      .catch(() => {
        if (!cancelled) setDocuments([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, businessId, repo])

  const candidates = useMemo<Candidate[]>(() => {
    const rows: Candidate[] = []
    for (const document of documents) {
      if (!document.extractedText) continue
      const paragraphs = document.extractedText
        .split(/\n{1,}/)
        .map((line) => line.trim())
        .filter((line) => line.length > 24)
      for (const paragraph of paragraphs) {
        rows.push({ documentId: document.id, filename: document.filename, text: paragraph })
      }
    }
    const needle = query.trim().toLowerCase()
    const filtered = needle ? rows.filter((row) => row.text.toLowerCase().includes(needle)) : rows
    return filtered.slice(0, 60)
  }, [documents, query])

  const withText = documents.filter((document) => document.extractedText).length

  return (
    <Modal
      open={open}
      title="Evidence from a document"
      description="Paragraphs read from the files uploaded for this business. Pick one to quote it."
      onClose={onClose}
      size="lg"
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Search size={16} aria-hidden className="text-muted" />
          <Input
            value={query}
            placeholder="Search the extracted text"
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search extracted text"
          />
        </div>
        {loading ? <p className="text-meta text-muted">Reading the documents…</p> : null}
        {!loading && withText === 0 ? (
          <EmptyState
            title="No extracted text yet"
            description="Upload a PDF, DOCX, XLSX, CSV or text file and its text is read automatically. Images and scans have no text to quote."
          />
        ) : null}
        {!loading && withText > 0 && candidates.length === 0 ? (
          <p className="text-meta text-muted">Nothing matches that search.</p>
        ) : null}
        <ul className="flex max-h-80 flex-col gap-2 overflow-auto">
          {candidates.map((candidate) => (
            <li key={`${candidate.documentId}-${candidate.text.slice(0, 40)}`} className="rounded-card border border-line p-3">
              <p className="text-micro text-muted">{candidate.filename}</p>
              <p className="mt-1 text-meta text-ink">{excerptFrom(candidate.text, 260)}</p>
              <div className="mt-2 flex justify-end">
                <Button
                  size="sm"
                  onClick={() => {
                    onPick(excerptFrom(candidate.text, 400), `${candidate.filename} (extracted text)`)
                    onClose()
                  }}
                >
                  Use as evidence
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
