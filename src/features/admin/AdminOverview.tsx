import { Link } from 'react-router-dom'
import { ArrowRight, Building2, ClipboardCheck, FileCheck2, ListChecks, Users } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { AuditStatusBadge } from '@/components/ui/Badge'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { ScoreTrendChart } from '@/components/ui/charts'
import { formatDate, relativeTime } from '@/domain/format'
import type { ActivityEntry, Audit, AuditVersion } from '@/domain/types'

function Kpi({ label, value, icon, hint }: { label: string; value: number; icon: React.ReactNode; hint?: string }) {
  return (
    <Card className="px-4 py-3">
      <div className="flex items-start justify-between">
        <span className="text-micro font-medium uppercase tracking-wide text-muted">{label}</span>
        <span className="text-muted">{icon}</span>
      </div>
      <p className="mt-1 text-kpi tabular">{value}</p>
      {hint ? <p className="text-micro text-muted">{hint}</p> : null}
    </Card>
  )
}

export function AdminOverview() {
  const repo = useRepository()
  const state = useAsync(async () => {
    const [metrics, audits, businesses, activity, versions] = await Promise.all([
      repo.metrics(),
      repo.listAudits(),
      repo.listBusinesses(),
      repo.listActivity(8),
      Promise.all((await repo.listAudits()).map((audit) => repo.listVersions(audit.id))),
    ])
    const businessName = new Map(businesses.map((business) => [business.id, business.name]))
    const latestByBusiness = new Map<string, AuditVersion>()
    versions.flat().forEach((version) => {
      const current = latestByBusiness.get(version.businessId)
      if (!current || version.version > current.version) latestByBusiness.set(version.businessId, version)
    })
    return { metrics, audits, businessName, activity, latest: [...latestByBusiness.values()] }
  }, [repo])

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  if (!state.data) return null

  const { metrics, audits, businessName, activity, latest } = state.data
  const awaiting = audits.filter((audit) => audit.status === 'under_review' || audit.status === 'analyzing')

  const columns: Column<Audit>[] = [
    {
      key: 'title',
      header: 'Audit',
      render: (audit) => (
        <div>
          <p className="font-medium text-ink">{audit.title}</p>
          <p className="text-micro text-muted">{businessName.get(audit.businessId) ?? 'Unknown business'}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (audit) => <AuditStatusBadge status={audit.status} /> },
    { key: 'updated', header: 'Updated', render: (audit) => <span className="text-meta text-muted">{formatDate(audit.updatedAt)}</span> },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (audit) => (
        <Link to={`/admin/audits/${audit.id}`} className="text-meta font-medium text-ink underline">
          Review
        </Link>
      ),
    },
  ]

  const activityColumns: Column<ActivityEntry>[] = [
    { key: 'summary', header: 'Activity', render: (entry) => <span className="text-ink">{entry.summary}</span> },
    { key: 'who', header: 'By', render: (entry) => <span className="text-meta text-muted">{entry.actorName}</span> },
    { key: 'when', header: 'When', align: 'right', render: (entry) => <span className="text-micro text-muted">{relativeTime(entry.createdAt)}</span> },
  ]

  return (
    <div>
      <PageHeader
        title="Overview"
        description="The consultant view of every client, business and audit on the platform."
        actions={
          <Link
            to="/admin/audits"
            className="inline-flex h-10 items-center gap-2 rounded-btn border border-accent bg-accent px-4 text-body font-medium text-ink hover:bg-accent-hover"
          >
            Go to audits <ArrowRight size={16} aria-hidden />
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Clients" value={metrics.totalClients} icon={<Users size={16} />} />
        <Kpi label="Businesses" value={metrics.totalBusinesses} icon={<Building2 size={16} />} />
        <Kpi label="Audits" value={metrics.totalAudits} icon={<ClipboardCheck size={16} />} />
        <Kpi label="Awaiting review" value={metrics.awaitingReview} icon={<ClipboardCheck size={16} />} hint="Analyzing or under review" />
        <Kpi label="Published" value={metrics.publishedAudits} icon={<FileCheck2 size={16} />} />
        <Kpi label="Active plans" value={metrics.activeActionPlans} icon={<ListChecks size={16} />} hint="Businesses with open actions" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Audits awaiting review"
            description="Nothing publishes until a finding is approved."
            action={
              <Link to="/admin/audits" className="text-meta font-medium text-ink underline">
                All audits
              </Link>
            }
          />
          {awaiting.length === 0 ? (
            <EmptyState title="No audits waiting" description="Every audit is either a draft or already published." />
          ) : (
            <DataTable columns={columns} rows={awaiting} rowKey={(audit) => audit.id} />
          )}
        </Card>

        <Card>
          <CardHeader title="Health score by business" description="Latest assessed version of each business." />
          <CardBody>
            {latest.filter((version) => version.scores.healthScore !== null).length === 0 ? (
              <EmptyState title="No scored audits yet" description="Record criterion assessments to produce a health score." />
            ) : (
              <ScoreTrendChart
                data={latest
                  .filter((version) => version.scores.healthScore !== null)
                  .map((version) => ({
                    label: (businessName.get(version.businessId) ?? 'Business').split(' ')[0],
                    health: version.scores.healthScore,
                    coverage: version.scores.coverage,
                    confidence: version.scores.confidence,
                  }))}
              />
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Recent activity"
          action={
            <Link to="/admin/activity" className="text-meta font-medium text-ink underline">
              Full log
            </Link>
          }
        />
        <DataTable columns={activityColumns} rows={activity} rowKey={(entry) => entry.id} empty="No activity recorded yet." />
      </Card>
    </div>
  )
}
