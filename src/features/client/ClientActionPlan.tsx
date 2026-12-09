import { useState } from 'react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { ActionItem, ActionStatus, Horizon } from '@/domain/types'
import { ACTION_STATUS_LABELS, HORIZONS } from '@/domain/constants'
import { Card, CardHeader, PageHeader } from '@/components/ui/Card'
import { ActionStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Select } from '@/components/ui/Field'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { ProgressBar } from '@/components/ui/Score'
import { useToast } from '@/components/ui/Toast'

export function ClientActionPlan() {
  const repo = useRepository()
  const toast = useToast()
  const [tab, setTab] = useState<'list' | 'roadmap'>('list')
  const state = useAsync(() => repo.listActionItems(), [repo])

  if (state.loading) return <LoadingBlock rows={5} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const items = state.data ?? []
  const done = items.filter((item) => item.status === 'done').length
  const progress = items.length === 0 ? 0 : Math.round((done / items.length) * 100)

  const update = async (item: ActionItem, status: ActionStatus) => {
    try {
      await repo.updateActionItem(item.id, { status })
      toast.success('Progress updated')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not update the action.')
    }
  }

  return (
    <div>
      <PageHeader title="Action plan" description="What is planned, who owns it and how far along it is." />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="text-card">Overall progress</p>
            <p className="text-meta text-muted">
              {done} of {items.length} actions complete
            </p>
          </div>
          <div className="w-full max-w-xs">
            <ProgressBar value={progress} tone={progress >= 60 ? 'success' : progress >= 30 ? 'warning' : 'critical'} right={`${progress}%`} />
          </div>
        </div>
      </Card>

      <Tabs
        items={[
          { key: 'list', label: 'List', count: items.length },
          { key: 'roadmap', label: '30 / 60 / 90' },
        ]}
        active={tab}
        onChange={(key) => setTab(key as typeof tab)}
      />

      <TabPanel>
        {items.length === 0 ? (
          <Card>
            <EmptyState title="No actions yet" description="Actions appear once your consultant approves recommendations." />
          </Card>
        ) : tab === 'list' ? (
          <div className="flex flex-col gap-3">
            {items.map((item) => (
              <Card key={item.id}>
                <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <PriorityBadge priority={item.priority} />
                      <ActionStatusBadge status={item.status} />
                      <span className="text-micro text-muted">Due {item.dueDate || 'not set'}</span>
                      {item.accepted === false ? <span className="text-micro text-muted">Declined</span> : null}
                    </div>
                    <p className="mt-1.5 text-card">{item.title}</p>
                    {item.description ? <p className="mt-0.5 text-meta text-muted">{item.description}</p> : null}
                    <p className="mt-1 text-micro text-muted">Expected impact: {item.expectedImpact || 'not stated'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={item.status}
                      onChange={(event) => void update(item, event.target.value as ActionStatus)}
                      className="h-9 w-36 py-1 text-meta"
                      aria-label={`Update status for ${item.title}`}
                    >
                      {Object.entries(ACTION_STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {HORIZONS.map((horizon: Horizon) => {
              const horizonItems = items.filter((item) => item.horizon === horizon)
              return (
                <Card key={horizon}>
                  <CardHeader title={`${horizon} days`} description={`${horizonItems.filter((item) => item.status === 'done').length} of ${horizonItems.length} complete`} />
                  <ul className="flex flex-col gap-2 p-3">
                    {horizonItems.length === 0 ? (
                      <li className="py-6 text-center text-micro text-muted">Nothing planned here</li>
                    ) : (
                      horizonItems.map((item) => (
                        <li key={item.id} className="rounded-btn border border-line px-3 py-2">
                          <p className="text-meta font-medium text-ink">{item.title}</p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <ActionStatusBadge status={item.status} />
                            <span className="text-micro text-muted">{item.dueDate || 'No date'}</span>
                          </div>
                        </li>
                      ))
                    )}
                  </ul>
                </Card>
              )
            })}
          </div>
        )}
      </TabPanel>
    </div>
  )
}
