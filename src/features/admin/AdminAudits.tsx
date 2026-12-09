import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { Audit, AuditCategoryKey, AuditStatus } from '@/domain/types'
import { AUDIT_CATEGORIES, AUDIT_STATUS_LABELS } from '@/domain/constants'
import { Card, PageHeader } from '@/components/ui/Card'
import { AuditStatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { FilterBar, SearchInput } from '@/components/ui/SearchFilter'
import { useToast } from '@/components/ui/Toast'
import { formatDate } from '@/domain/format'

export function AdminAudits() {
  const repo = useRepository()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | AuditStatus>('all')
  const [creating, setCreating] = useState(false)
  const [businessId, setBusinessId] = useState('')
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [categories, setCategories] = useState<AuditCategoryKey[]>(['brand', 'digital_ux', 'marketing'])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const state = useAsync(async () => {
    const [audits, businesses] = await Promise.all([repo.listAudits(), repo.listBusinesses()])
    return { audits, businesses }
  }, [repo])

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { audits, businesses } = state.data ?? { audits: [], businesses: [] }

  const businessName = (id: string) => businesses.find((business) => business.id === id)?.name ?? 'Unknown business'

  const filtered = audits.filter((audit) => {
    const matchesQuery =
      audit.title.toLowerCase().includes(query.toLowerCase()) ||
      businessName(audit.businessId).toLowerCase().includes(query.toLowerCase())
    const matchesStatus = status === 'all' || audit.status === status
    return matchesQuery && matchesStatus
  })

  const openCreate = () => {
    setBusinessId(businesses[0]?.id ?? '')
    setTitle('')
    setSummary('')
    setCategories(['brand', 'digital_ux', 'marketing'])
    setError(null)
    setCreating(true)
  }

  const create = async () => {
    if (!businessId) {
      setError('Choose the business this audit belongs to.')
      return
    }
    if (!title.trim()) {
      setError('Give the audit a title.')
      return
    }
    if (categories.length === 0) {
      setError('Select at least one audit category.')
      return
    }
    setBusy(true)
    try {
      const audit = await repo.createAudit({ businessId, title: title.trim(), categories, summary })
      toast.success('Audit created')
      setCreating(false)
      window.location.hash = `#/admin/audits/${audit.id}`
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the audit.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<Audit>[] = [
    {
      key: 'title',
      header: 'Audit',
      render: (audit) => (
        <div>
          <Link to={`/admin/audits/${audit.id}`} className="font-medium text-ink underline">
            {audit.title}
          </Link>
          <p className="text-micro text-muted">{businessName(audit.businessId)}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (audit) => <AuditStatusBadge status={audit.status} /> },
    {
      key: 'categories',
      header: 'Categories',
      render: (audit) => <span className="tabular text-meta text-muted">{audit.categories.length}</span>,
    },
    { key: 'updated', header: 'Updated', render: (audit) => <span className="text-meta text-muted">{formatDate(audit.updatedAt)}</span> },
    { key: 'published', header: 'Published', render: (audit) => <span className="text-meta text-muted">{formatDate(audit.publishedAt)}</span> },
  ]

  return (
    <div>
      <PageHeader
        title="Audits"
        description="Draft, analyse, review and publish audits. Publishing never overwrites a previous version."
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={openCreate} disabled={businesses.length === 0}>
            New audit
          </Button>
        }
      />
      <Card>
        <div className="p-4">
          <FilterBar>
            <SearchInput value={query} onChange={setQuery} placeholder="Search audits" className="w-full sm:w-72" />
            <Select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="h-10 w-44" aria-label="Filter by status">
              <option value="all">All statuses</option>
              {Object.entries(AUDIT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </FilterBar>
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(audit) => audit.id}
            empty={
              <EmptyState
                title="No audits match"
                description={businesses.length === 0 ? 'Add a business before creating an audit.' : 'Try a different search or status.'}
              />
            }
          />
        </div>
      </Card>

      <Modal
        open={creating}
        title="New audit"
        description="Choose the business and the categories that apply to it. Not every business needs every category."
        onClose={() => setCreating(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void create()} loading={busy}>
              Create audit
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Business" htmlFor="audit-business" required>
            <Select id="audit-business" value={businessId} onChange={(event) => setBusinessId(event.target.value)}>
              {businesses.map((business) => (
                <option key={business.id} value={business.id}>
                  {business.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Audit title" htmlFor="audit-title" required>
            <Input id="audit-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Q4 growth audit" />
          </Field>
          <Field label="Audit categories" required hint="Each category is scored and assessed independently.">
            <div className="grid gap-2 sm:grid-cols-2">
              {AUDIT_CATEGORIES.map((category) => {
                const checked = categories.includes(category.key)
                return (
                  <label
                    key={category.key}
                    className={`flex cursor-pointer items-start gap-2 rounded-btn border px-3 py-2 text-meta ${
                      checked ? 'border-ink bg-canvas' : 'border-line'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-ink"
                      checked={checked}
                      onChange={() =>
                        setCategories((current) =>
                          current.includes(category.key)
                            ? current.filter((key) => key !== category.key)
                            : [...current, category.key],
                        )
                      }
                    />
                    <span>
                      <span className="block font-medium text-ink">{category.label}</span>
                      <span className="block text-micro text-muted">Weight {category.defaultWeight}%</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </Field>
          <Field label="Scope note" htmlFor="audit-summary" hint="What this audit covers, in one or two sentences.">
            <Textarea id="audit-summary" value={summary} onChange={(event) => setSummary(event.target.value)} />
          </Field>
          {error ? (
            <p role="alert" className="text-meta text-critical">
              {error}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}
