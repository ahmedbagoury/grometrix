import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { readConfig } from '@/app/config'
import { createSupabaseClient } from '@/data/supabase'
import { LoadingBlock } from '@/components/ui/States'
import type { ScanReport, SharedScan } from '@/domain/scan'
import { AuditReport } from './AuditReport'

/**
 * The client's view: one shared report, read only. No navigation, no other
 * clients, no admin controls. The data comes from one function that takes an
 * exact slug, so this page cannot be used to find anyone else's report.
 *
 * The page is the report: the same five tabs and seventeen sections the
 * consultant sees, and the browser's own print dialog is the PDF.
 */
export function SharedReportPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const [scan, setScan] = useState<SharedScan | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)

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

  return (
    <div className="report-page">
      <AuditReport name={scan.businessName} report={scan.report} shareUrl={window.location.href} />
    </div>
  )
}
