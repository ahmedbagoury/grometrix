import { useState } from 'react'
import { Download, FileText, Trash2 } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { BusinessDocument, DocumentCategory } from '@/domain/types'
import { DOCUMENT_CATEGORY_LABELS } from '@/domain/constants'
import { formatBytes, formatDate } from '@/domain/format'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Select, Textarea } from '@/components/ui/Field'
import { FileUpload } from '@/components/ui/FileUpload'
import { ConfirmDialog } from '@/components/ui/Modal'
import { ExtractionBadge, DocumentTextModal } from '@/features/shared/DocumentText'
import { useDocumentUpload } from '@/features/shared/useDocumentUpload'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'

export function ClientDocuments() {
  const repo = useRepository()
  const toast = useToast()
  const [category, setCategory] = useState<DocumentCategory>('company_profile')
  const [note, setNote] = useState('')
  const [deleting, setDeleting] = useState<BusinessDocument | null>(null)
  const [reading, setReading] = useState<BusinessDocument | null>(null)
  const [busy, setBusy] = useState(false)

  const state = useAsync(async () => {
    const businesses = await repo.listBusinesses()
    const business = businesses[0] ?? null
    const documents = business ? await repo.listDocuments(business.id) : []
    return { business, documents }
  }, [repo])

  // Declared before any early return so the hook order never changes.
  const uploader = useDocumentUpload(state.data?.business?.id ?? null, () => state.reload())

  if (state.loading) return <LoadingBlock rows={4} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { business, documents } = state.data ?? { business: null, documents: [] }

  if (!business) {
    return (
      <div>
        <PageHeader title="Documents" />
        <Card>
          <EmptyState title="No business yet" description="Documents are stored per business." />
        </Card>
      </div>
    )
  }

  const upload = async (file: File) => {
    await uploader.upload(file, category, note)
    setNote('')
  }

  const open = async (document: BusinessDocument) => {
    const url = await repo.documentUrl(document)
    if (!url) {
      toast.error('This file has no stored content in demo mode (over 512 KB files are metadata only).')
      return
    }
    window.open(url, '_blank', 'noopener')
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await repo.deleteDocument(deleting.id)
      toast.success('Document deleted')
      setDeleting(null)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not delete the document.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader title="Documents" description="Brand guidelines, reports and anything else the assessment needs." />

      <Card className="mb-6">
        <CardHeader title="Upload a document" description="Files are stored privately and are only visible to you and your consultant." />
        <CardBody className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Document type" htmlFor="document-category">
              <Select id="document-category" value={category} onChange={(event) => setCategory(event.target.value as DocumentCategory)}>
                {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Note" htmlFor="document-note" hint="Optional context for your consultant.">
              <Textarea id="document-note" value={note} onChange={(event) => setNote(event.target.value)} className="min-h-10" />
            </Field>
          </div>
          <FileUpload onUpload={upload} disabled={uploader.busy} />
          {uploader.stage ? <p className="text-micro text-muted">{uploader.stage}…</p> : null}
          <p className="text-micro text-muted">
            Text inside the file is read in your browser and kept with the document, so your consultant can quote it as evidence.
            Nothing is sent anywhere to do that.
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Your documents" description={`${documents.length} file${documents.length === 1 ? '' : 's'}`} />
        {documents.length === 0 ? (
          <EmptyState title="No documents yet" description="Upload the files your consultant asked for." />
        ) : (
          <ul className="divide-y divide-line">
            {documents.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-meta font-medium text-ink">{document.filename}</p>
                  <p className="text-micro text-muted">
                    {DOCUMENT_CATEGORY_LABELS[document.category]} · {formatBytes(document.byteSize)} · {formatDate(document.createdAt)}
                  </p>
                  {document.note ? <p className="text-micro text-muted">{document.note}</p> : null}
                  {document.extractionNote && document.extractionStatus !== 'extracted' ? (
                    <p className="text-micro text-muted">{document.extractionNote}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{document.mimeType.split('/')[1]?.toUpperCase() ?? 'FILE'}</Badge>
                  <ExtractionBadge document={document} />
                  {document.extractedText ? (
                    <Button size="sm" variant="ghost" icon={<FileText size={14} aria-hidden />} onClick={() => setReading(document)}>
                      Text
                    </Button>
                  ) : null}
                  <Button size="sm" variant="secondary" icon={<Download size={14} aria-hidden />} onClick={() => void open(document)}>
                    Open
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={14} aria-hidden />}
                    onClick={() => setDeleting(document)}
                    aria-label={`Delete ${document.filename}`}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <DocumentTextModal document={reading} onClose={() => setReading(null)} />

      <ConfirmDialog
        open={!!deleting}
        title="Delete document"
        message={`Delete ${deleting?.filename ?? 'this file'}? This cannot be undone.`}
        confirmLabel="Delete"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
      />
    </div>
  )
}
