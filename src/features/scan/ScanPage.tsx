import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Link2, Paperclip, Plus, X } from 'lucide-react'
import { useSession } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { extractDocumentText, MAX_EXTRACTED_CHARS } from '@/domain/extract'
import {
  normaliseScanUrl,
  type ScanReport as ScanReportData,
  type SiteScan,
} from '@/domain/scan'
import { ScanFrame } from './ScanFrame'
import { cn } from '@/lib/cn'
import { Badge } from '@/components/ui/Badge'

interface ScanDocument {
  filename: string
  excerpt: string
}

/**
 * The front door: one address, one button.
 *
 * Everything else on this screen is optional and folded away, because the point is
 * that a person can paste a link and get a readable report without filling in a form
 * or creating records first.
 */
export function ScanPage() {
  const { repo, config } = useSession()
  const navigate = useNavigate()
  const fileInput = useRef<HTMLInputElement>(null)

  const [params] = useSearchParams()
  const [url, setUrl] = useState(() => params.get('url') ?? '')
  const [context, setContext] = useState('')
  const [links, setLinks] = useState('')
  const [documents, setDocuments] = useState<ScanDocument[]>([])
  const [showDetails, setShowDetails] = useState(false)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const [scans, setScans] = useState<SiteScan[] | null>(null)
  const [dragging, setDragging] = useState(false)

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const picked: ScanDocument[] = []
    for (const file of Array.from(files).slice(0, 3)) {
      try {
        const extracted = await extractDocumentText(file)
        picked.push({ filename: file.name, excerpt: (extracted.text ?? '').slice(0, MAX_EXTRACTED_CHARS) })
      } catch {
        picked.push({ filename: file.name, excerpt: '' })
      }
    }
    setDocuments((current) => [...current, ...picked].slice(0, 3))
  }

  const removeFile = (index: number) => {
    setDocuments((current) => current.filter((_, at) => at !== index))
  }

  const run = async () => {
    setError('')
    const target = normaliseScanUrl(url)
    if (!target) {
      setError('That does not look like a website address. Try something like tovadesigns.com.')
      return
    }
    if (!config.supabaseUrl) {
      setError('This build is not connected to a project, so the site reader is not available.')
      return
    }
    if (!repo) {
      setError('Sign in first.')
      return
    }

    setBusy(true)
    setStage('Reading the site…')
    try {
      const response = await fetch(`${config.supabaseUrl}/functions/v1/scan-site`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: config.supabaseAnonKey,
          Authorization: `Bearer ${config.supabaseAnonKey}`,
        },
        body: JSON.stringify({
          url: target,
          context: context.trim(),
          links: links
            .split(/\s+/)
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 3),
          documents,
        }),
      })

      if (response.status === 404) {
        throw new Error('The site reader is not deployed on this project yet.')
      }
      const payload = (await response.json()) as ScanReportData & { error?: string }
      if (!response.ok) throw new Error(payload.error ?? `The site reader answered ${response.status}.`)
      if (payload.error) throw new Error(payload.error)

      setStage('Saving the report…')
      const scan = await repo.createScan({
        url: target,
        businessId: null,
        businessName: payload.business?.name ?? target,
        report: payload,
      })
      setReload((n) => n + 1)
      navigate(`/scan/${scan.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The scan did not finish.')
      setStage('')
    } finally {
      setBusy(false)
    }
  }

  // A retry from an incomplete report arrives with the address in the query, so
  // the scan starts on its own: the retry is one action, not two.
  const autoRan = useRef(false)
  useEffect(() => {
    if (autoRan.current) return
    autoRan.current = true
    if (!params.get('url')) return
    void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The scans he has already run, newest first. It comes from the project, not
  // from this tab, so a reload shows the same list.
  const [reload, setReload] = useState(0)
  useEffect(() => {
    if (!repo) return
    let alive = true
    void repo
      .listScans(20)
      .then((rows) => {
        if (alive) setScans(rows)
      })
      .catch(() => {
        if (alive) setScans([])
      })
    return () => {
      alive = false
    }
  }, [repo, reload])

  return (
    <ScanFrame current="scan">
    <div className="mx-auto max-w-3xl py-6 pb-14">
      <header className="mb-8">
        <h1 className="text-page">Paste a website. Read what a buyer sees.</h1>
        <p className="mt-2 max-w-xl text-body text-muted">
          One address is all it needs. You get back what the business is, what a buyer meets in the first ten
          minutes, what is broken, and what closes each gap, with the page behind every point.
        </p>
      </header>

      <Card>
        <CardBody className="space-y-4">
          <Field label="Website address" htmlFor="scan-url">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Link2 size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                <Input
                  id="scan-url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !busy) void run()
                  }}
                  placeholder="Enter website link here"
                  className="pl-9"
                  autoFocus
                  disabled={busy}
                />
              </div>
              <Button onClick={() => void run()} loading={busy} icon={<ArrowRight size={16} aria-hidden />}>
                Read this site
              </Button>
            </div>
          </Field>

          {stage ? <p className="text-meta text-muted">{stage}</p> : null}
          {error ? (
            <p role="alert" className="rounded-btn border border-critical/30 bg-critical/5 px-3 py-2 text-meta text-critical">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => setShowDetails((current) => !current)}
            className="inline-flex items-center gap-1.5 text-meta font-medium text-muted hover:text-ink"
          >
            <Plus size={14} className={showDetails ? 'rotate-45 transition-transform' : 'transition-transform'} aria-hidden />
            Add context, files or extra links (optional)
          </button>

          {showDetails ? (
            <div className="space-y-4 rounded-btn border border-line bg-canvas/60 p-4">
              <Field label="One line of context" htmlFor="scan-context" hint="Anything the site cannot tell us, such as the market or the goal.">
                <Input
                  id="scan-context"
                  value={context}
                  onChange={(event) => setContext(event.target.value)}
                  placeholder="Market, goal or constraint"
                  disabled={busy}
                />
              </Field>

              <Field label="Extra links" htmlFor="scan-links" hint="One per line, up to three. A catalogue or a trade page the home page hides.">
                <Textarea
                  id="scan-links"
                  value={links}
                  onChange={(event) => setLinks(event.target.value)}
                  placeholder={'One link per line, up to three.'}
                  disabled={busy}
                />
              </Field>

              <div>
                <p className="text-meta font-medium text-ink">Files</p>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  className="hidden"
                  accept=".pdf,.docx,.xlsx,.csv,.txt,.html"
                  onChange={(event) => {
                    void addFiles(event.target.files)
                    event.target.value = ''
                  }}
                />
                {/* The whole area is the target: on a phone there is no drag, so a
                    tap anywhere in it opens the picker. */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Add up to three files"
                  onClick={() => {
                    if (!busy) fileInput.current?.click()
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      if (!busy) fileInput.current?.click()
                    }
                  }}
                  onDragOver={(event) => {
                    event.preventDefault()
                    if (!busy) setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragging(false)
                    if (!busy) void addFiles(event.dataTransfer.files)
                  }}
                  className={cn(
                    'mt-2 flex cursor-pointer flex-col items-center gap-1 rounded-btn border-2 border-dashed px-4 py-6 text-center transition-colors',
                    dragging ? 'border-ink bg-canvas' : 'border-line bg-canvas/50 hover:border-ink/40',
                    busy && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <Paperclip size={18} className="text-muted" aria-hidden />
                  <p className="text-meta font-medium text-ink">
                    {dragging ? 'Drop the files here' : 'Drag up to three files here, or tap to choose them'}
                  </p>
                  <p className="text-micro text-muted">
                    PDF, DOCX, XLSX, CSV, TXT or HTML. The text inside each file is read in your browser.
                  </p>
                </div>

                {documents.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {documents.map((document, index) => (
                      <li
                        key={`${document.filename}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-btn border border-line bg-surface px-3 py-2"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-meta text-ink">{document.filename}</span>
                          <span className="block text-micro text-muted">
                            {document.excerpt.length} characters read
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            removeFile(index)
                          }}
                          className="shrink-0 rounded-btn p-1 text-muted hover:bg-canvas hover:text-ink"
                          aria-label={`Remove ${document.filename}`}
                        >
                          <X size={14} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <section id="history" className="mt-10 scroll-mt-6">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-card">Your reports</h2>
          <span className="text-micro text-muted">
            {scans === null ? 'Loading…' : `${scans.length} ${scans.length === 1 ? 'report' : 'reports'}`}
          </span>
        </div>

        {scans !== null && scans.length === 0 ? (
          <Card>
            <CardBody>
              <p className="text-meta text-muted">
                No report yet. Paste an address above and the first one lands here, with the ones after it.
              </p>
            </CardBody>
          </Card>
        ) : null}

        {scans !== null && scans.length > 0 ? (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {scans.map((scan) => {
              const mode = scan.report.model?.mode
              const tone = scan.report.model?.used ? 'info' : mode === 'pending' ? 'warning' : mode === 'off' ? 'neutral' : 'critical'
              const label = scan.report.model?.used
                ? 'Written reading'
                : mode === 'pending'
                  ? 'Reading pending'
                  : mode === 'off' ? 'Checks only' : 'Reading failed'
              return (
                <li key={scan.id}>
                  <Link
                    to={`/scan/${scan.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-meta font-medium text-ink">{scan.businessName}</span>
                      <span className="block truncate text-micro text-muted">
                        {scan.url.replace(/^https?:\/\//, '').replace(/\/$/, '')} · {new Date(scan.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge tone={tone as 'info' | 'warning' | 'critical' | 'neutral'}>{label}</Badge>
                      <ArrowRight size={16} className="text-ink/40" aria-hidden />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : null}
      </section>

      <p className="mt-6 text-micro text-muted">
        Nothing is invented: where the site does not say something, the report says it is not known. The written
        reading needs a model key on the project; without one the report is the mechanical checks only, and says so.
      </p>
    </div>
    </ScanFrame>
  )
}
