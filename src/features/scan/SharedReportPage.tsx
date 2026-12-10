import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { readConfig } from '@/app/config'
import { createSupabaseClient } from '@/data/supabase'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { LoadingBlock } from '@/components/ui/States'
import {
  evidenceLabel,
  modelSummary,
  pageFor,
  scanCounts,
  type ScanCheck,
  type ScanReport,
  type SharedScan,
} from '@/domain/scan'

const stateLabel: Record<ScanCheck['state'], string> = {
  pass: 'Fine',
  fail: 'Broken',
  unknown: 'Not known',
}

/** The real render of the page a finding cites, or a plain statement that it is missing. */
function Shot({ report, url }: { report: ScanReport; url: string | null }) {
  const [failed, setFailed] = useState(false)
  const page = pageFor(report, url)
  if (!url || !page) return null
  if (failed || !page.screenshotUrl) {
    return <p className="mt-2 text-micro text-muted">The screenshot of {evidenceLabel(url)} did not render.</p>
  }
  return (
    <figure className="mt-3 break-inside-avoid">
      <img
        src={page.screenshotUrl}
        alt={`Screenshot of ${evidenceLabel(url)}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full max-w-md rounded-card border border-line"
      />
      <figcaption className="mt-1 text-micro text-muted">Screenshot of {evidenceLabel(url)}</figcaption>
    </figure>
  )
}

function Source({ url, quote }: { url: string | null; quote?: string }) {
  if (!url && !quote) return <p className="mt-1 text-micro text-muted">No page behind this point.</p>
  return (
    <p className="mt-1 text-micro text-muted">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2">
          {evidenceLabel(url)}
        </a>
      ) : (
        'No page recorded'
      )}
      {quote ? <span> · "{quote}"</span> : null}
    </p>
  )
}

/**
 * The client's view: one shared report, read only. No navigation, no other
 * clients, no admin controls. The data comes from one function that takes an
 * exact slug, so this page cannot be used to find anyone else's report.
 */
export function SharedReportPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const [scan, setScan] = useState<SharedScan | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [makingPdf, setMakingPdf] = useState(false)
  const [pdfError, setPdfError] = useState(false)

  const client = useMemo(() => {
    const config = readConfig()
    if (config.mode !== 'supabase') return null
    return createSupabaseClient(config.supabaseUrl, config.supabaseAnonKey)
  }, [])

  useEffect(() => {
    let alive = true
    const load = async () => {
      if (!client) {
        if (alive) {
          setMissing(true)
          setLoading(false)
        }
        return
      }
      const { data, error } = await client.rpc('get_shared_scan', { scan_slug: slug })
      if (!alive) return
      const row = Array.isArray(data) ? data[0] : null
      if (error || !row) {
        setMissing(true)
      } else {
        setScan({
          id: row.id as string,
          url: row.url as string,
          businessName: row.business_name as string,
          report: row.report as ScanReport,
          createdAt: row.created_at as string,
        })
      }
      setLoading(false)
    }
    void load()
    return () => {
      alive = false
    }
  }, [client, slug])

  if (loading) return <LoadingBlock rows={6} />

  if (missing || !scan) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="text-h2 font-semibold text-ink">This link does not open a report.</h1>
        <p className="mt-3 text-body text-muted">
          It may have been revoked, or the address may be incomplete. Ask whoever sent it for a current link.
        </p>
      </div>
    )
  }

  const report = scan.report
  const counts = scanCounts(report)

  const download = async () => {
    setMakingPdf(true)
    setPdfError(false)
    try {
      const { buildReportPdf, downloadBlob, pdfFileName } = await import('./reportPdf')
      const blob = await buildReportPdf(scan)
      downloadBlob(blob, pdfFileName(scan.businessName))
    } catch {
      setPdfError(true)
    } finally {
      setMakingPdf(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 print:max-w-none print:px-0">
      <header className="mb-6">
        <p className="text-micro uppercase tracking-wide text-muted">Report</p>
        <h1 className="mt-1 text-h1 font-semibold text-ink">{scan.businessName}</h1>
        <p className="mt-1 text-meta text-muted">
          Read from {evidenceLabel(report.finalUrl || scan.url)} on{' '}
          {new Date(scan.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
        </p>
        <div className="mt-4 print:hidden">
          <Button
            variant="secondary"
            size="sm"
            icon={<Download size={14} aria-hidden />}
            disabled={makingPdf}
            onClick={() => void download()}
          >
            {makingPdf ? 'Building the PDF…' : 'Download the report (PDF)'}
          </Button>
          <p className="mt-2 text-micro text-muted">
            {pdfError ? 'The PDF could not be built. Use your browser\'s print dialog instead.' : 'A file with these sections and screenshots.'}
          </p>
        </div>
      </header>

      <p className="mb-6 text-meta text-muted">
        {counts.pages} pages read · {counts.failing} broken · {counts.passing} fine · {counts.unknown} not known
      </p>

      <Card className="mb-6 break-inside-avoid">
        <CardHeader title="What this business is" description="In its own words where the site has them." />
        <CardBody>
          <p className="text-body text-ink">{report.business.whatItIs}</p>
          <p className="mt-4 text-meta font-medium text-ink">Who it is for</p>
          <p className="text-body text-ink">{report.business.audience}</p>
          <p className="mt-3 text-micro text-muted">{modelSummary(report)}</p>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader title="What a buyer sees in the first ten minutes" description="In the order a buyer meets it, each point with the page it came from." />
        <CardBody>
          <ol className="space-y-4">
            {report.buyerView.map((point, index) => (
              <li key={`${point.text}-${index}`} className="flex gap-3 break-inside-avoid">
                <span className="mt-0.5 w-5 shrink-0 text-meta font-medium text-muted">{index + 1}</span>
                <div>
                  <p className="text-body text-ink">{point.text}</p>
                  <Source url={point.sourceUrl} quote={point.quote} />
                  <Shot report={report} url={point.sourceUrl} />
                </div>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader title="The gaps, and what closes each one" description="One gap per line, with the page that shows it." />
        <CardBody>
          {report.gaps.length === 0 ? (
            <p className="text-body text-muted">No gap was found in what could be read. That is not the same as a clean site.</p>
          ) : (
            <ol className="space-y-5">
              {report.gaps.map((gap, index) => (
                <li key={`${gap.gap}-${index}`} className="border-b border-line pb-4 last:border-0 last:pb-0">
                  <div className="flex gap-3">
                    <span className="mt-0.5 w-5 shrink-0 text-meta font-medium text-muted">{index + 1}</span>
                    <div>
                      <p className="text-body text-ink">{gap.gap}</p>
                      <p className="mt-1 text-body text-muted">
                        <span className="font-medium text-ink">What closes it: </span>
                        {gap.closes}
                      </p>
                      <Source url={gap.sourceUrl} quote={gap.quote} />
                      <Shot report={report} url={gap.sourceUrl} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>

      <Card className="mb-6 break-inside-avoid">
        <CardHeader title="What to do, in this order" description="One step per line. Nothing here needs a decision first." />
        <CardBody>
          <ol className="space-y-3">
            {report.actions.map((action) => (
              <li key={`${action.order}-${action.text}`} className="flex gap-3">
                <span className="mt-0.5 w-5 shrink-0 text-meta font-medium text-muted">{action.order}</span>
                <div>
                  <p className="text-body text-ink">{action.text}</p>
                  <Source url={action.sourceUrl} />
                </div>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="How this was read" description="Every check, including the ones that passed, so the report can be argued with." />
        <CardBody>
          <ul className="space-y-3">
            {report.checks.map((check) => (
              <li key={check.id} className="flex items-start justify-between gap-3 border-b border-line pb-2 last:border-0">
                <div>
                  <p className="text-meta font-medium text-ink">{check.label}</p>
                  <p className="text-micro text-muted">{check.detail}</p>
                </div>
                <span className="shrink-0 text-micro text-muted">{stateLabel[check.state]}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-meta font-medium text-ink">Pages read</p>
            <ul className="mt-1 space-y-1">
              {report.pages.map((page) => (
                <li key={page.url} className="text-micro text-muted">
                  {evidenceLabel(page.url)} · {page.status ?? 'no response'} · {page.words} words
                </li>
              ))}
            </ul>
          </div>
        </CardBody>
      </Card>
    </div>
  )
}
