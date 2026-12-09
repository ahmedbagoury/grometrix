import { useState } from 'react'
import { FileText } from 'lucide-react'
import type { BusinessDocument } from '@/domain/types'
import { EXTRACTION_LABELS, excerptFrom } from '@/domain/extract'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

const toneFor = (document: BusinessDocument) => {
  switch (document.extractionStatus) {
    case 'extracted':
      return 'success' as const
    case 'empty':
    case 'unsupported':
      return 'warning' as const
    case 'failed':
      return 'critical' as const
    default:
      return 'neutral' as const
  }
}

export function ExtractionBadge({ document }: { document: BusinessDocument }) {
  const label =
    document.extractionStatus === 'extracted'
      ? `${document.extractedText.length.toLocaleString()} chars`
      : EXTRACTION_LABELS[document.extractionStatus]
  return <Badge tone={toneFor(document)}>{label}</Badge>
}

/** The extracted text, readable and citable, with the reason when there is none. */
export function DocumentTextModal({ document, onClose }: { document: BusinessDocument | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  if (!document) return null
  const text = document.extractedText

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Modal
      open
      title={document.filename}
      description={document.extractionNote || EXTRACTION_LABELS[document.extractionStatus]}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {text ? (
            <Button variant="secondary" onClick={() => void copy()}>
              {copied ? 'Copied' : 'Copy text'}
            </Button>
          ) : null}
          <Button onClick={onClose}>Close</Button>
        </>
      }
    >
      {text ? (
        <div className="flex flex-col gap-2">
          <p className="text-micro text-muted">
            {text.length.toLocaleString()} characters read from the file. The consultant can cite any of this as evidence.
          </p>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-card border border-line bg-canvas p-3 text-meta text-ink">
            {text}
          </pre>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-card border border-line bg-canvas p-3">
          <FileText size={16} aria-hidden className="mt-0.5 text-muted" />
          <p className="text-meta text-muted">{document.extractionNote || 'No text was extracted from this file.'}</p>
        </div>
      )}
    </Modal>
  )
}

/** Compact one-line preview used in tables. */
export function extractionPreview(document: BusinessDocument): string {
  return document.extractedText ? excerptFrom(document.extractedText, 140) : document.extractionNote
}
