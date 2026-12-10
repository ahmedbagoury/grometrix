import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Copy, ExternalLink, Link2, Trash2 } from 'lucide-react'
import { useSession } from '@/app/session'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import {
  evidenceLabel,
  isUnknown,
  makeShareSlug,
  pageFor,
  modelSummary,
  scanCounts,
  type ScanCheck,
  type ScanReport,
  type SiteScan,
} from '@/domain/scan'

const stateTone: Record<ScanCheck['state'], 'success' | 'critical' | 'neutral'> = {
  pass: 'success',
  fail: 'critical',
  unknown: 'neutral',
}

const stateLabel: Record<ScanCheck['state'], string> = {
  pass: 'Fine',
  fail: 'Broken',
  unknown: 'Not known',
}


/** The real render of the page a finding cites. Never a placeholder: if the render
 *  did not come back, the item says so. */
function PageShot({ report, url, size = 'md' }: { report: ScanReport; url: string | null; size?: 'sm' | 'md' }) {
  const [failed, setFailed] = useState(false)
  const page = pageFor(report, url)
  if (!url || !page) return null
  if (failed || !page.screenshotUrl) {
    return <p className="mt-2 text-micro text-muted">The screenshot of {evidenceLabel(url)} did not render.</p>
  }
  return (
    <figure className="mt-3">
      <a href={page.screenshotUrl} target="_blank" rel="noreferrer">
        <img
          src={page.screenshotUrl}
          alt={`Screenshot of ${evidenceLabel(url)}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full rounded-card border border-line ${size === 'sm' ? 'max-w-[220px]' : 'max-w-md'}`}
        />
      </a>
      <figcaption className="mt-1 text-micro text-muted">Screenshot of {evidenceLabel(url)}</figcaption>
    </figure>
  )
}

function Evidence({ url, quote }: { url: string | null; quote?: string }) {
  if (!url && !quote) return <p className="mt-1 text-micro text-muted">No page behind this point.</p>
  return (
    <p className="mt-1 text-micro text-muted">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2 hover:text-ink">
          {evidenceLabel(url)}
        </a>
      ) : (
        'No page recorded'
      )}
      {quote ? <span className="text-muted"> · "{quote}"</span> : null}
    </p>
  )
}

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
      <div className="mx-auto max-w-3xl">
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
      const slug = makeShareSlug(scan.businessName)
      const updated = await repo.shareScan(scan.id, slug)
      setShareSlug(updated.shareSlug ?? slug)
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
        <Badge tone={report.model.used ? 'info' : 'neutral'}>{report.model.used ? 'Written reading' : 'Mechanical checks'}</Badge>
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

      <Card className="mb-6">
        <CardHeader title="What this business is" description="In its own words where the site has them." />
        <CardBody className="space-y-3">
          <p className="text-body text-ink">{report.business.whatItIs || 'Not known from the site.'}</p>
          <div>
            <p className="text-meta font-medium text-ink">Who it is for</p>
            <p className={isUnknown(report.business.audience) ? 'text-body text-muted' : 'text-body text-ink'}>
              {report.business.audience || 'Not known from the site.'}
            </p>
          </div>
          <p className="text-micro text-muted">{modelSummary(report)}</p>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader
          title="What a buyer sees in the first ten minutes"
          description="In the order a buyer meets it, each point with the page it came from."
        />
        <CardBody>
          <ol className="space-y-4">
            {report.buyerView.map((point, index) => (
              <li key={`${point.text}-${index}`} className="flex gap-3">
                <span className="mt-0.5 w-5 shrink-0 text-meta font-medium text-muted">{index + 1}</span>
                <div>
                  <p className="text-body text-ink">{point.text}</p>
                  <Evidence url={point.sourceUrl} quote={point.quote} />
                  <PageShot report={report} url={point.sourceUrl} size="sm" />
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
                      <Evidence url={gap.sourceUrl} quote={gap.quote} />
                      <PageShot report={report} url={gap.sourceUrl} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader title="What to do, in this order" description="One step per line. Nothing here needs a decision first." />
        <CardBody>
          <ol className="space-y-3">
            {report.actions.map((action) => (
              <li key={`${action.order}-${action.text}`} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-micro font-medium text-accent-ink">
                  {action.order}
                </span>
                <div>
                  <p className="text-body text-ink">{action.text}</p>
                  {action.sourceUrl ? <Evidence url={action.sourceUrl} /> : null}
                </div>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="How this was read"
          description="Every check, including the ones that passed, so the report can be argued with."
        />
        <CardBody>
          <ul className="divide-y divide-line">
            {report.checks.map((check) => (
              <li key={check.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-meta font-medium text-ink">{check.label}</p>
                  <p className="text-micro text-muted">{check.detail}</p>
                </div>
                <Badge tone={stateTone[check.state]}>{stateLabel[check.state]}</Badge>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-meta font-medium text-ink">Pages read</p>
            <ul className="mt-1 space-y-1">
              {report.pages.map((page) => (
                <li key={page.url} className="text-micro text-muted">
                  <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink">
                    {evidenceLabel(page.url)} <ExternalLink size={11} aria-hidden />
                  </a>
                  {' · '}
                  {page.status ?? 'no response'} · {page.words} words
                  {page.prices.length > 0 ? ` · ${page.prices.length} prices` : ''}
                  {page.screenshotUrl ? (
                    <img
                      src={page.screenshotUrl}
                      alt={`Screenshot of ${evidenceLabel(page.url)}`}
                      loading="lazy"
                      className="mt-2 block w-full max-w-[220px] rounded-card border border-line"
                    />
                  ) : (
                    <span> · screenshot did not render</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </CardBody>
      </Card>
    </div>
  )
}
