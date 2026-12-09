import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { ActionItem, ActionStatus, Horizon } from '@/domain/types'
import { ACTION_STATUS_LABELS, HORIZONS, PRIORITY_LABELS } from '@/domain/constants'
import { daysFromNow } from '@/domain/format'
import type { ActionItemWrite } from '@/data/repository'
import { Card, CardHeader, PageHeader } from '@/components/ui/Card'
import { ActionStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal, ConfirmDialog } from '@/components/ui/Modal'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { FilterBar, SearchInput } from '@/components/ui/SearchFilter'
import { useToast } from '@/components/ui/Toast'

const BOARD_COLUMNS: ActionStatus[] = ['not_started', 'in_progress', 'blocked', 'done']

export function AdminActionPlans() {
  const repo = useRepository()
  const toast = useToast()
  const [tab, setTab] = useState<'list' | 'board' | 'roadmap'>('list')
  const [query, setQuery] = useState('')
  const [businessFilter, setBusinessFilter] = useState('all')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<ActionItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<ActionItemWrite | null>(null)

  const state = useAsync(async () => {
    const [items, businesses, audits] = await Promise.all([
      repo.listActionItems(),
      repo.listBusinesses(),
      repo.listAudits(),
    ])
    return { items, businesses, audits }
  }, [repo])

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { items, businesses, audits } = state.data ?? { items: [], businesses: [], audits: [] }

  const businessName = (id: string) => businesses.find((business) => business.id === id)?.name ?? 'Unknown business'

  const openCreate = () => {
    const first = businesses[0]
    if (!first) return
    setDraft({
      businessId: first.id,
      auditId: null,
      findingId: null,
      title: '',
      description: '',
      priority: 'high',
      effort: 'medium',
      expectedImpact: '',
      owner: '',
      dueDate: daysFromNow(30),
      horizon: 30,
      status: 'not_started',
      accepted: null,
    })
    setCreating(true)
  }

  const save = async () => {
    if (!draft) return
    if (!draft.title.trim()) {
      toast.error('Give the action a title.')
      return
    }
    setBusy(true)
    try {
      await repo.createActionItem(draft)
      toast.success('Action created')
      setCreating(false)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not create the action.')
    } finally {
      setBusy(false)
    }
  }

  const changeStatus = async (item: ActionItem, status: ActionStatus) => {
    try {
      await repo.updateActionItem(item.id, { status })
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not update the action.')
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await repo.deleteActionItem(deleting.id)
      toast.success('Action deleted')
      setDeleting(null)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not delete the action.')
    } finally {
      setBusy(false)
    }
  }

  const filtered = items.filter((item) => {
    const matchesQuery =
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      businessName(item.businessId).toLowerCase().includes(query.toLowerCase())
    const matchesBusiness = businessFilter === 'all' || item.businessId === businessFilter
    return matchesQuery && matchesBusiness
  })

  const columns: Column<ActionItem>[] = [
    {
      key: 'title',
      header: 'Action',
      render: (item) => (
        <div>
          <p className="font-medium text-ink">{item.title}</p>
          <p className="text-micro text-muted">{businessName(item.businessId)}</p>
        </div>
      ),
    },
    { key: 'priority', header: 'Priority', render: (item) => <PriorityBadge priority={item.priority} /> },
    { key: 'owner', header: 'Owner', render: (item) => <span className="text-meta">{item.owner || '—'}</span> },
    { key: 'due', header: 'Due', render: (item) => <span className="tabular text-meta">{item.dueDate || '—'}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <Select
          value={item.status}
          onChange={(event) => void changeStatus(item, event.target.value as ActionStatus)}
          className="h-8 w-36 py-1 text-meta"
          aria-label={`Status for ${item.title}`}
        >
          {Object.entries(ACTION_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (item) => (
        <button type="button" onClick={() => setDeleting(item)} className="text-meta font-medium text-critical underline">
          Delete
        </button>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Action plans"
        description="Every recommendation the clients are working on, across all businesses."
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={openCreate} disabled={businesses.length === 0}>
            New action
          </Button>
        }
      />

      <FilterBar>
        <SearchInput value={query} onChange={setQuery} placeholder="Search actions" className="w-full sm:w-72" />
        <Select value={businessFilter} onChange={(event) => setBusinessFilter(event.target.value)} className="h-10 w-56" aria-label="Filter by business">
          <option value="all">All businesses</option>
          {businesses.map((business) => (
            <option key={business.id} value={business.id}>
              {business.name}
            </option>
          ))}
        </Select>
      </FilterBar>

      <Tabs
        items={[
          { key: 'list', label: 'List', count: filtered.length },
          { key: 'board', label: 'Board' },
          { key: 'roadmap', label: '30 / 60 / 90' },
        ]}
        active={tab}
        onChange={(key) => setTab(key as typeof tab)}
      />

      <TabPanel>
        {tab === 'list' ? (
          <Card>
            <DataTable
              columns={columns}
              rows={filtered}
              rowKey={(item) => item.id}
              empty={<EmptyState title="No actions" description="Approve findings to turn them into actions, or add one manually." />}
            />
          </Card>
        ) : null}

        {tab === 'board' ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {BOARD_COLUMNS.map((status) => {
              const columnItems = filtered.filter((item) => item.status === status)
              return (
                <Card key={status} className="flex flex-col">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2">
                    <span className="text-meta font-medium text-ink">{ACTION_STATUS_LABELS[status]}</span>
                    <span className="tabular text-micro text-muted">{columnItems.length}</span>
                  </div>
                  <ul className="flex flex-1 flex-col gap-2 p-2">
                    {columnItems.length === 0 ? (
                      <li className="px-2 py-6 text-center text-micro text-muted">Nothing here</li>
                    ) : (
                      columnItems.map((item) => (
                        <li key={item.id} className="rounded-btn border border-line bg-canvas/50 px-3 py-2">
                          <p className="text-meta font-medium text-ink">{item.title}</p>
                          <p className="mt-0.5 text-micro text-muted">{businessName(item.businessId)}</p>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <PriorityBadge priority={item.priority} />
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
        ) : null}

        {tab === 'roadmap' ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {HORIZONS.map((horizon: Horizon) => {
              const horizonItems = filtered.filter((item) => item.horizon === horizon)
              const done = horizonItems.filter((item) => item.status === 'done').length
              return (
                <Card key={horizon}>
                  <CardHeader
                    title={`${horizon} days`}
                    description={`${done} of ${horizonItems.length} complete`}
                  />
                  <ul className="flex flex-col gap-2 p-3">
                    {horizonItems.length === 0 ? (
                      <li className="py-6 text-center text-micro text-muted">No actions in this window</li>
                    ) : (
                      horizonItems.map((item) => (
                        <li key={item.id} className="rounded-btn border border-line px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-meta font-medium text-ink">{item.title}</p>
                            <ActionStatusBadge status={item.status} />
                          </div>
                          <p className="mt-0.5 text-micro text-muted">
                            {businessName(item.businessId)} · {item.owner || 'Unassigned'} · due {item.dueDate || '—'}
                          </p>
                        </li>
                      ))
                    )}
                  </ul>
                </Card>
              )
            })}
          </div>
        ) : null}
      </TabPanel>

      <p className="mt-4 text-micro text-muted">
        {audits.length} audits feed these plans.{' '}
        <Link to="/admin/audits" className="underline">
          Review audits
        </Link>
      </p>

      <Modal
        open={creating}
        title="New action"
        description="Actions can come from a finding or be added directly."
        onClose={() => setCreating(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void save()} loading={busy}>
              Create action
            </Button>
          </>
        }
      >
        {draft ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business" htmlFor="action-business" required>
              <Select
                id="action-business"
                value={draft.businessId}
                onChange={(event) => setDraft({ ...draft, businessId: event.target.value, auditId: null })}
              >
                {businesses.map((business) => (
                  <option key={business.id} value={business.id}>
                    {business.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Linked audit" htmlFor="action-audit">
              <Select
                id="action-audit"
                value={draft.auditId ?? ''}
                onChange={(event) => setDraft({ ...draft, auditId: event.target.value || null })}
              >
                <option value="">Not linked</option>
                {audits
                  .filter((audit) => audit.businessId === draft.businessId)
                  .map((audit) => (
                    <option key={audit.id} value={audit.id}>
                      {audit.title}
                    </option>
                  ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Action title" htmlFor="action-title" required>
                <Input id="action-title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Description" htmlFor="action-description">
                <Textarea id="action-description" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
              </Field>
            </div>
            <Field label="Priority" htmlFor="action-priority">
              <Select id="action-priority" value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as ActionItemWrite['priority'] })}>
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Horizon" htmlFor="action-horizon">
              <Select id="action-horizon" value={String(draft.horizon)} onChange={(event) => setDraft({ ...draft, horizon: Number(event.target.value) as Horizon })}>
                {HORIZONS.map((horizon) => (
                  <option key={horizon} value={horizon}>
                    {horizon} days
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Owner" htmlFor="action-owner">
              <Input id="action-owner" value={draft.owner} onChange={(event) => setDraft({ ...draft, owner: event.target.value })} />
            </Field>
            <Field label="Due date" htmlFor="action-due">
              <Input id="action-due" type="date" value={draft.dueDate} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Expected impact" htmlFor="action-impact">
                <Textarea id="action-impact" value={draft.expectedImpact} onChange={(event) => setDraft({ ...draft, expectedImpact: event.target.value })} />
              </Field>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete action"
        message={`Remove "${deleting?.title ?? 'this action'}" from the plan?`}
        confirmLabel="Delete action"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
      />
    </div>
  )
}
