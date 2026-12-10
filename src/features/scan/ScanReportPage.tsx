import { useEffect, useState } from 'react'
import { ReportBody } from './ReportBody'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Copy, ExternalLink, Link2, Trash2 } from 'lucide-react'
import { useSession } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { evidenceLabel, isUnknown, scanCounts, type ScanReport, type SiteScan } from '@/domain/scan'

/**
 * The report page: the Tova structure, in the app.
 *
 * What the business is, what a buyer meets, the gaps with what closes each one, then
 * the order to do it in. Every point carries the page it came from. No scores.
 */
export function ScanReportPage() {
  const { scanId } = useParams<{ scanId: string }>()
  const { repo } = useSession()
  const toast = useToast()
  const navigate = useNavigate()

  const [scan, setScan] = useState<SiteScan | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [shareSlug, setShareSlug] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (!repo || !scanId) return
      setLoading(true)
      const found = await repo.getScan(scanId)
      if (!cancelled) {
        setScan(found)
        setShareSlug(found?.shareSlug ?? null)
        setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [repo, scanId])

  if (loading) return <LoadingBlock rows={6} />
  if (!scan) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title="Report not found" description="This report is not on this project, or it was deleted." />
        <Button variant="secondary" icon={<ArrowLeft size={16} aria-hidden />} onClick={() => navigate('/scan')}>
          Read another site
        </Button>
      </div>
    )
  }

  const report: ScanReport = scan.report
  const counts = scanCounts(report)

  const keepAsBusiness = async () => {
    if (!repo) return
    setSaving(true)
    try {
      const client = await repo.createClient({
        name: scan.businessName,
        contactEmail: '',
        contactPhone: '',
        companyName: scan.businessName,
        status: 'active',
      })
      const business = await repo.createBusiness({
        clientId: client.id,
        name: scan.businessName,
        industry: '',
        businessType: '',
        businessModel: '',
        companySize: '',
        location: '',
        website: report.finalUrl || report.url,
        storeUrl: '',
        landingPages: '',
        socials: { linkedin: '', instagram: '', facebook: '', x: '', other: '' },
        description: report.business.whatItIs,
        productsServices: '',
        targetAudience: isUnknown(report.business.audience) ? '' : report.business.audience,
        competitorCountEstimate: 0,
        goals: '',
        stage: '',
      })
      await repo.createScan({
        url: scan.url,
        businessId: business.id,
        businessName: scan.businessName,
        report,
      })
      toast.show(`${business.name} now has a business record.`, 'success')
      navigate(`/admin/businesses/${business.id}`)
    } catch (cause) {
      toast.show(cause instanceof Error ? cause.message : 'Could not create the business.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const shareUrl = shareSlug ? `${window.location.origin}${window.location.pathname}#/r/${shareSlug}` : ''

  const share = async () => {
    if (!repo) return
    setSharing(true)
    try {
      const slug = await repo.shareScan(scan.id)
      setShareSlug(slug)
      toast.show('Client link ready.', 'success')
    } catch (cause) {
      toast.show(cause instanceof Error ? cause.message : 'Could not create the link.', 'error')
    } finally {
      setSharing(false)
    }
  }

  const revoke = async () => {
    if (!repo) return
    setSharing(true)
    try {
      await repo.revokeScanShare(scan.id)
      setShareSlug(null)
      toast.show('Link revoked. The old address no longer opens.', 'info')
    } catch (cause) {
      toast.show(cause instanceof Error ? cause.message : 'Could not revoke the link.', 'error')
    } finally {
      setSharing(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      toast.show('Link copied.', 'success')
    } catch {
      toast.show('Copy failed. Select the address and copy it.', 'error')
    }
  }

  const remove = async () => {
    if (!repo) return
    await repo.deleteScan(scan.id)
    toast.show('Report deleted.', 'info')
    navigate('/scan')
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={scan.businessName}
        description={`Read from ${evidenceLabel(report.finalUrl || report.url)} on ${new Date(scan.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`}
        breadcrumb={
          <span className="flex items-center gap-3">
            <Link to="/scan" className="hover:text-ink">
              ← Another site
            </Link>
            <Link to="/admin" className="hover:text-ink">
              Consultant workspace
            </Link>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void keepAsBusiness()} loading={saving}>
              Keep as a business
            </Button>
            <Button variant="ghost" size="sm" icon={<Trash2 size={14} aria-hidden />} onClick={() => void remove()}>
              Delete
            </Button>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge tone={report.model.used ? 'info' : report.model.mode === 'pending' ? 'warning' : 'critical'}>
          {report.model.used
            ? 'Written reading'
            : report.model.mode === 'pending'
              ? 'Reading being prepared'
              : 'Incomplete · written reading failed'}
        </Badge>
        <span className="text-micro text-muted">
          {counts.pages} pages read · {counts.failing} broken · {counts.passing} fine · {counts.unknown} not known
        </span>
      </div>

      <Card className="mb-6">
        <CardHeader
          title="Client link"
          description="One link for this report. The client sees this report and nothing else."
        />
        <CardBody>
          {shareSlug ? (
            <div className="space-y-3">
              <p className="break-all text-meta text-ink">{shareUrl}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => void copy()}>
                  Copy link
                </Button>
                <Button variant="secondary" size="sm" icon={<ExternalLink size={14} aria-hidden />} onClick={() => window.open(shareUrl, '_blank')}>
                  Open it
                </Button>
                <Button variant="ghost" size="sm" onClick={() => void revoke()} loading={sharing}>
                  Revoke
                </Button>
              </div>
              <p className="text-micro text-muted">Revoking kills this address immediately. A new link gets a new address.</p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" size="sm" icon={<Link2 size={14} aria-hidden />} onClick={() => void share()} loading={sharing}>
                Create client link
              </Button>
              <span className="text-micro text-muted">Named after the business, with a short random suffix.</span>
            </div>
          )}
        </CardBody>
      </Card>

      <ReportBody
        report={report}
        onRetry={() => navigate(`/scan?url=${encodeURIComponent(report.finalUrl || report.url)}`)}
      />
    </div>
  )
}
