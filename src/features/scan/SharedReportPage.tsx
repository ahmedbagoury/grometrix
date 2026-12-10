import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { readConfig } from '@/app/config'
import { createSupabaseClient } from '@/data/supabase'
import { Button } from '@/components/ui/Button'
import { LoadingBlock } from '@/components/ui/States'
import { evidenceLabel, type ScanReport, type SharedScan } from '@/domain/scan'
import { REPORT_SECTIONS, ReportBody, type ReportSection } from './ReportBody'

/**
 * The client's PDF is the browser printing this page: what they save is what
 * they were reading, the same sections and screenshots, with print CSS
 * deciding the page breaks. A document rebuilt by a library drifts from the
 * page the moment the page changes, and the drift is invisible until a client
 * sees it. Returns false only when the browser has no print dialog at all.
 */
function printReport(): boolean {
  if (typeof window === 'undefined' || typeof window.print !== 'function') return false
  window.print()
  return true
}

/**
 * The client's view: one shared report, read only. No navigation, no other
 * clients, no admin controls. The data comes from one function that takes an
 * exact slug, so this page cannot be used to find anyone else's report.
 */
export function SharedReportPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  // The section lives in the address so a link can point at one: ?section=findings.
  const [params, setParams] = useSearchParams()
  const asked = params.get('section')
  const section: ReportSection =
    REPORT_SECTIONS.some((entry) => entry.key === asked) ? (asked as ReportSection) : 'overview'
  const [copied, setCopied] = useState(false)
  const [scan, setScan] = useState<SharedScan | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [makingPdf, setMakingPdf] = useState(false)
  const [pdfError, setPdfError] = useState(false)
  // Set only when this browser has no print dialog, so the page had to build
  // the file itself. The client is told which of the two they got.
  const [usedFallback, setUsedFallback] = useState(false)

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
        <h1 className="text-page text-ink">This link does not open a report.</h1>
        <p className="mt-3 text-body text-muted">
          It may have been revoked, or the address may be incomplete. Ask whoever sent it for a current link.
        </p>
      </div>
    )
  }

  const report = scan.report

  const sectionUrl = (key: ReportSection) => {
    const base = `${window.location.origin}${window.location.pathname}#/r/${slug}`
    return key === 'overview' ? base : `${base}?section=${key}`
  }

  const copySectionLink = async () => {
    try {
      await navigator.clipboard.writeText(sectionUrl(section))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  /**
   * Printing the page is the normal path. jsPDF is only reached when the
   * browser cannot print at all.
   */
  const download = async () => {
    if (printReport()) return
    setUsedFallback(true)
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
    <div className="report-page mx-auto max-w-5xl px-6 py-10 print:max-w-none print:px-0">
      {/*
        The printed page needs its own furniture at the top of EVERY page. A
        fixed element is painted over the flow and collides with the text, so
        the furniture lives in a table header instead: print engines repeat a
        table header on each page and give it real space above the content.
        On screen the table is scaffolding with no effect on the layout.
      */}
      <table className="report-print-shell">
        <thead>
          <tr>
            <td>
              <div className="print-running-head">
                <span>{scan.businessName}</span>
                <span>Grometrix · {evidenceLabel(report.finalUrl || scan.url)}</span>
              </div>
            </td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
      <header className="mb-8 border-b border-line pb-6">
        <p className="text-micro font-medium uppercase tracking-[0.12em] text-muted">Report</p>
        <h1 className="mt-2 text-page text-ink">{scan.businessName}</h1>
        <p className="mt-2 text-meta text-muted">
          Read from {evidenceLabel(report.finalUrl || scan.url)} on{' '}
          {new Date(scan.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.
        </p>
        <div className="mt-5 print:hidden">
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
            {pdfError
              ? "This browser could not print the page and the generated file failed too. Use the browser menu: Print, then Save as PDF."
              : usedFallback
                ? "This browser has no print dialog, so the file was generated instead. It carries the same sections."
                : "Your browser's print dialog opens. Choose 'Save as PDF' as the destination."}
          </p>
        </div>
      </header>

      <nav aria-label="Report sections" className="mb-6 print:hidden">
        {/* One row that scrolls on a phone rather than wrapping into a second
            line with the copy button stranded under it. */}
        <div className="relative">
        <div className="-mx-6 flex items-center gap-1 overflow-x-auto border-b border-line px-6 sm:mx-0 sm:px-0">
        {REPORT_SECTIONS.map((entry) => {
          const active = entry.key === section
          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => setParams(entry.key === 'overview' ? {} : { section: entry.key }, { replace: true })}
              aria-current={active ? 'page' : undefined}
              className={
                active
                  ? 'shrink-0 whitespace-nowrap rounded-t-btn border-b-2 border-ink px-3 py-2 text-meta font-medium text-ink'
                  : 'shrink-0 whitespace-nowrap rounded-t-btn border-b-2 border-transparent px-3 py-2 text-meta text-muted hover:text-ink'
              }
            >
              {entry.label}
            </button>
          )
        })}
        </div>
        {/* The row scrolls on a phone; this says so instead of ending on a
            clipped letter that looks like the last tab. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-6 top-0 h-full w-20 bg-gradient-to-l from-canvas from-40% via-canvas/80 to-transparent sm:hidden"
        />
        </div>
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => void copySectionLink()}
            className="rounded-btn px-2 py-1 text-micro text-muted hover:text-ink"
          >
            {copied ? 'Link copied' : 'Copy link to this section'}
          </button>
        </div>
      </nav>

      <ReportBody report={report} section={section} />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
