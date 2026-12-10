import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Link2, Paperclip, Plus } from 'lucide-react'
import { useSession } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { extractDocumentText, MAX_EXTRACTED_CHARS } from '@/domain/extract'
import { normaliseScanUrl, type ScanReport as ScanReportData } from '@/domain/scan'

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

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-8">
        <div className="flex items-center justify-between">
          <p className="text-micro uppercase tracking-wide text-muted">GROMETRIX</p>
          <Link to="/admin" className="text-micro text-muted underline decoration-line underline-offset-2 hover:text-ink">
            Consultant workspace
          </Link>
        </div>
        <h1 className="mt-2 text-page">Paste a website. Read what a buyer sees.</h1>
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
                  placeholder="tovadesigns.com"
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
                  placeholder="Egyptian ceramics maker, wants EU trade buyers"
                  disabled={busy}
                />
              </Field>

              <Field label="Extra links" htmlFor="scan-links" hint="One per line, up to three. A catalogue or a trade page the home page hides.">
                <Textarea
                  id="scan-links"
                  value={links}
                  onChange={(event) => setLinks(event.target.value)}
                  placeholder={'https://example.com/catalogue\nhttps://example.com/trade'}
                  disabled={busy}
                />
              </Field>

              <div>
                <p className="text-meta font-medium text-ink">Files</p>
                <p className="mt-0.5 text-micro text-muted">
                  Up to three. The text inside each file is read here, in your browser, and used as context.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    className="hidden"
                    accept=".pdf,.docx,.xlsx,.csv,.txt,.html"
                    onChange={(event) => void addFiles(event.target.files)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Paperclip size={14} aria-hidden />}
                    onClick={() => fileInput.current?.click()}
                    disabled={busy}
                  >
                    Choose files
                  </Button>
                  {documents.map((document) => (
                    <span key={document.filename} className="text-micro text-muted">
                      {document.filename} · {document.excerpt.length} chars
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <p className="mt-4 text-micro text-muted">
        Nothing is invented: where the site does not say something, the report says it is not known. The written
        reading needs a model key on the project; without one the report is the mechanical checks only, and says so.
      </p>
    </div>
  )
}
