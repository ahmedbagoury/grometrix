import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { Business } from '@/domain/types'
import { BusinessForm, emptyBusiness, type BusinessFormValues } from '@/features/shared/BusinessForm'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { FilterBar, SearchInput } from '@/components/ui/SearchFilter'
import { useToast } from '@/components/ui/Toast'
import { formatDate } from '@/domain/format'

export function AdminBusinesses() {
  const repo = useRepository()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [clientId, setClientId] = useState('')
  const [values, setValues] = useState<BusinessFormValues>(emptyBusiness(''))
  const [busy, setBusy] = useState(false)

  const state = useAsync(async () => {
    const [businesses, clients, audits, versions] = await Promise.all([
      repo.listBusinesses(),
      repo.listClients(),
      repo.listAudits(),
      repo.listAudits().then((rows) => Promise.all(rows.map((audit) => repo.listVersions(audit.id)))),
    ])
    return { businesses, clients, audits, versions: versions.flat() }
  }, [repo])

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { businesses, clients, audits, versions } = state.data ?? { businesses: [], clients: [], audits: [], versions: [] }

  const clientName = (id: string) => clients.find((client) => client.id === id)?.companyName ?? 'Unassigned'
  const latestScore = (businessId: string) => {
    const rows = versions.filter((version) => version.businessId === businessId)
    if (rows.length === 0) return null
    return rows.sort((a, b) => b.version - a.version)[0].scores.healthScore
  }

  const filtered = businesses.filter((business) => {
    const needle = query.toLowerCase()
    return (
      business.name.toLowerCase().includes(needle) ||
      business.industry.toLowerCase().includes(needle) ||
      clientName(business.clientId).toLowerCase().includes(needle)
    )
  })

  const openCreate = () => {
    const first = clients[0]?.id ?? ''
    setClientId(first)
    setValues(emptyBusiness(first))
    setCreating(true)
  }

  const create = async (form: BusinessFormValues) => {
    setBusy(true)
    try {
      await repo.createBusiness({ ...form, clientId })
      toast.success('Business created')
      setCreating(false)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not create the business.')
    } finally {
      setBusy(false)
    }
  }

  const columns: Column<Business>[] = [
    {
      key: 'name',
      header: 'Business',
      render: (business) => (
        <div>
          <Link to={`/admin/businesses/${business.id}`} className="font-medium text-ink underline">
            {business.name}
          </Link>
          <p className="text-micro text-muted">{business.industry || 'Industry not set'}</p>
        </div>
      ),
    },
    { key: 'client', header: 'Client', render: (business) => <span className="text-meta">{clientName(business.clientId)}</span> },
    { key: 'type', header: 'Model', render: (business) => <span className="text-meta text-muted">{business.businessModel || business.businessType || '—'}</span> },
    {
      key: 'audits',
      header: 'Audits',
      align: 'right',
      render: (business) => <span className="tabular text-meta">{audits.filter((audit) => audit.businessId === business.id).length}</span>,
    },
    {
      key: 'score',
      header: 'Health',
      align: 'right',
      render: (business) => {
        const score = latestScore(business.id)
        return <span className="tabular text-meta">{score === null ? '—' : score}</span>
      },
    },
    { key: 'updated', header: 'Updated', render: (business) => <span className="text-meta text-muted">{formatDate(business.updatedAt)}</span> },
  ]

  return (
    <div>
      <PageHeader
        title="Businesses"
        description="Business profiles, their client owner and the audits attached to them."
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={openCreate} disabled={clients.length === 0}>
            New business
          </Button>
        }
      />
      <Card>
        <div className="p-4">
          <FilterBar>
            <SearchInput value={query} onChange={setQuery} placeholder="Search businesses" className="w-full sm:w-72" />
          </FilterBar>
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(business) => business.id}
            empty={
              <EmptyState
                title="No businesses yet"
                description={clients.length === 0 ? 'Create a client first, then add a business.' : 'Add the first business profile.'}
              />
            }
          />
        </div>
      </Card>

      <Modal open={creating} title="New business" description="A business belongs to exactly one client." onClose={() => setCreating(false)} size="xl">
        <div className="mb-4">
          <Field label="Client" htmlFor="business-client" required>
            <Select
              id="business-client"
              value={clientId}
              onChange={(event) => {
                setClientId(event.target.value)
                setValues(emptyBusiness(event.target.value))
              }}
            >
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.companyName}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <BusinessForm
          initial={values}
          submitting={busy}
          submitLabel="Create business"
          onSubmit={create}
          onCancel={() => setCreating(false)}
        />
      </Modal>
    </div>
  )
}
