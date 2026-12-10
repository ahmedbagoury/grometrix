import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Check, Copy, Download } from 'lucide-react'
import { readConfig } from '@/app/config'
import { createSupabaseClient } from '@/data/supabase'
import { Button } from '@/components/ui/Button'
import { LoadingBlock } from '@/components/ui/States'
import { evidenceLabel, type ScanReport, type SharedScan } from '@/domain/scan'
import { ReportBody, ReportIdentity, ReportNavigation, ReportPager, useReportSection } from './ReportBody'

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
  const nav = useReportSection()
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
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
          revision: typeof row.revision === 'number' ? row.revision : null,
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

  const copySectionLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 2500)
    } catch {
      setCopyState('failed')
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
      <ReportIdentity name={scan.businessName} report={report} revision={scan.revision ?? null} tools={
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          {/* The report URL belongs with the other thing you can do to the
              report, and on the dark header it needs a blue that carries on
              near-black rather than the light-surface blue. The label stays at
              every width, kept on one line, and wraps below the button only if
              the two ever stop fitting side by side. */}
          <button
            type="button"
            onClick={() => void copySectionLink()}
            aria-label={copyState === 'copied' ? 'Report URL copied' : 'Copy the report URL'}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-btn px-1.5 text-[13px] font-medium text-[#93C5FD] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93C5FD]"
          >
            {copyState === 'copied' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
            <span className="whitespace-nowrap">{copyState === 'copied' ? 'Copied' : 'Copy report URL'}</span>
          </button>
          <Button variant="secondary" size="sm" icon={<Download size={14} aria-hidden />} disabled={makingPdf} onClick={() => void download()}>
            {makingPdf ? 'Building PDF…' : 'Download PDF'}
          </Button>
        </div>
      } />
      {pdfError || usedFallback ? <p role="status" className="mb-3 text-meta text-muted print:hidden">{pdfError ? "The PDF could not be made. Use your browser's Print menu, then Save as PDF." : 'The PDF was generated for this browser. It includes every report section.'}</p> : null}
      <ReportNavigation nav={nav} />
      {copyState === 'failed' ? <p role="status" className="mb-3 text-meta text-muted print:hidden">Copy was blocked. You can copy this section's address from your browser.</p> : null}
      <div id="report-section-start" tabIndex={-1} className="scroll-mt-36 focus:outline-none">
        <ReportBody report={report} section={nav.section} nav={nav} />
      </div>
      <ReportPager nav={nav} />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
