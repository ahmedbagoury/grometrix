import { Link } from 'react-router-dom'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { Audit } from '@/domain/types'
import { formatDate } from '@/domain/format'
import { Card, PageHeader } from '@/components/ui/Card'
import { AuditStatusBadge } from '@/components/ui/Badge'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'

export function ClientAudits() {
  const repo = useRepository()
  const state = useAsync(() => repo.listAudits(), [repo])

  if (state.loading) return <LoadingBlock rows={4} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const audits = state.data ?? []

  const columns: Column<Audit>[] = [
    {
      key: 'title',
      header: 'Audit',
      render: (audit) => (
        <div>
          <Link to={`/workspace/audits/${audit.id}`} className="font-medium text-ink underline">
            {audit.title}
          </Link>
          <p className="text-micro text-muted">{audit.categories.length} categories</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (audit) => <AuditStatusBadge status={audit.status} /> },
    { key: 'published', header: 'Published', render: (audit) => <span className="text-meta text-muted">{formatDate(audit.publishedAt)}</span> },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (audit) => (
        <Link to={`/workspace/audits/${audit.id}`} className="text-meta font-medium text-ink underline">
          Open
        </Link>
      ),
    },
  ]

  return (
    <div>
      <PageHeader title="Audit results" description="Every published assessment of your business, including earlier versions." />
      <Card>
        <DataTable
          columns={columns}
          rows={audits}
          rowKey={(audit) => audit.id}
          empty={<EmptyState title="No published audits yet" description="Your consultant publishes an audit when the findings are approved." />}
        />
      </Card>
    </div>
  )
}
