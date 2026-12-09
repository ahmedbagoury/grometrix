import { useState } from 'react'
import { useRepository } from '@/app/session'
import { extractDocumentText } from '@/domain/extract'
import type { BusinessDocument, DocumentCategory } from '@/domain/types'
import { useToast } from '@/components/ui/Toast'

/**
 * Upload with extraction. The file's text is read in the browser first, then stored
 * with the document, so a profile or a report becomes usable evidence the moment it
 * lands. Extraction never blocks the upload: a file that cannot be read is still
 * stored, with the reason recorded.
 */
export function useDocumentUpload(businessId: string | null, onDone: () => void) {
  const repo = useRepository()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')

  const upload = async (file: File, category: DocumentCategory, note: string): Promise<BusinessDocument | null> => {
    if (!businessId) return null
    setBusy(true)
    try {
      setStage('Reading the file')
      const extraction = await extractDocumentText(file)
      setStage('Uploading')
      const document = await repo.uploadDocument({
        businessId,
        category,
        note,
        file,
        extractedText: extraction.text,
        extractionStatus: extraction.status,
        extractionNote: extraction.note,
      })
      if (extraction.status === 'extracted') {
        toast.success(`${file.name} uploaded, ${extraction.text.length.toLocaleString()} characters of text read`)
      } else {
        toast.show(`${file.name} uploaded. ${extraction.note}`, 'info')
      }
      onDone()
      return document
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Upload failed.')
      return null
    } finally {
      setStage('')
      setBusy(false)
    }
  }

  return { upload, busy, stage }
}
