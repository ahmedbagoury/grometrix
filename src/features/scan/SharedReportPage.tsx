import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { readConfig } from '@/app/config'
import { createSupabaseClient } from '@/data/supabase'
import { Button } from '@/components/ui/Button'
import { LoadingBlock } from '@/components/ui/States'
import { evidenceLabel, type ScanReport, type SharedScan } from '@/domain/scan'
import { ReportBody } from './ReportBody'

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
        <h1 className="text-page text-ink">This link does not open a report.</h1>
        <p className="mt-3 text-body text-muted">
          It may have been revoked, or the address may be incomplete. Ask whoever sent it for a current link.
        </p>
      </div>
    )
  }

  const report = scan.report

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
    <div className="mx-auto max-w-5xl px-6 py-10 print:max-w-none print:px-0">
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
              ? "The PDF could not be built. Use your browser's print dialog instead."
              : 'A file with these sections and screenshots.'}
          </p>
        </div>
      </header>

      <ReportBody report={report} />
    </div>
  )
}
