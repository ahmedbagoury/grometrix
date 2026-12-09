import { useState } from 'react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { ActivityEntry } from '@/domain/types'
import { formatDateTime } from '@/domain/format'
import { Card, PageHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { FilterBar, SearchInput } from '@/components/ui/SearchFilter'

export function AdminActivity() {
  const repo = useRepository()
  const [query, setQuery] = useState('')
  const state = useAsync(() => repo.listActivity(100), [repo])

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />

  const rows = (state.data ?? []).filter((entry) => {
    const needle = query.toLowerCase()
    return entry.summary.toLowerCase().includes(needle) || entry.actorName.toLowerCase().includes(needle)
  })

  const columns: Column<ActivityEntry>[] = [
    { key: 'when', header: 'When', width: '180px', render: (entry) => <span className="tabular text-meta text-muted">{formatDateTime(entry.createdAt)}</span> },
    { key: 'summary', header: 'Activity', render: (entry) => <span className="text-ink">{entry.summary}</span> },
    {
      key: 'actor',
      header: 'Actor',
      render: (entry) => (
        <span className="text-meta">
          {entry.actorName} <span className="text-micro text-muted">({entry.actorRole === 'admin' ? 'consultant' : 'client'})</span>
        </span>
      ),
    },
    { key: 'action', header: 'Action', render: (entry) => <span className="font-mono text-micro text-muted">{entry.action}</span> },
  ]

  return (
    <div>
      <PageHeader title="Activity log" description="Who changed what, across clients, audits, documents and actions." />
      <Card>
        <div className="p-4">
          <FilterBar>
            <SearchInput value={query} onChange={setQuery} placeholder="Search activity" className="w-full sm:w-72" />
          </FilterBar>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(entry) => entry.id}
            empty={<EmptyState title="No activity" description="Actions taken in the platform appear here." />}
          />
        </div>
      </Card>
    </div>
  )
}
