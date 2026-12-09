import { useRef, useState } from 'react'
import { Paperclip, Upload } from 'lucide-react'
import { ACCEPTED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from '@/domain/constants'
import { validateUpload } from '@/domain/validation'
import { formatBytes } from '@/domain/format'
import { Button } from './Button'

export function FileUpload({
  onUpload,
  disabled,
  hint,
}: {
  onUpload: (file: File) => Promise<void>
  disabled?: boolean
  hint?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<File | null>(null)

  const pick = (file: File | null) => {
    setError(null)
    if (!file) {
      setPending(null)
      return
    }
    const check = validateUpload(file)
    if (!check.valid) {
      setError(check.error ?? 'That file cannot be uploaded.')
      setPending(null)
      return
    }
    setPending(file)
  }

  const submit = async () => {
    if (!pending) return
    setBusy(true)
    try {
      await onUpload(pending)
      setPending(null)
      if (inputRef.current) inputRef.current.value = ''
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_UPLOAD_TYPES}
        className="sr-only"
        id="document-upload"
        onChange={(event) => pick(event.target.files?.[0] ?? null)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          icon={<Paperclip size={16} aria-hidden />}
          onClick={() => inputRef.current?.click()}
          disabled={disabled || busy}
        >
          Choose file
        </Button>
        {pending ? (
          <>
            <span className="text-meta text-muted">
              {pending.name} · {formatBytes(pending.size)}
            </span>
            <Button type="button" onClick={submit} loading={busy} icon={<Upload size={16} aria-hidden />}>
              Upload
            </Button>
          </>
        ) : (
          <span className="text-micro text-muted">
            {hint ?? `PDF, DOCX, XLSX, CSV, images · up to ${formatBytes(MAX_UPLOAD_BYTES)}`}
          </span>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-micro text-critical">
          {error}
        </p>
      ) : null}
    </div>
  )
}
