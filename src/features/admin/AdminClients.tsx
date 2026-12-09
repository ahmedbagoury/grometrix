import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import { validateClient, type FieldErrors } from '@/domain/validation'
import { formatDate } from '@/domain/format'
import type { Client } from '@/domain/types'
import type { ClientWrite } from '@/data/repository'
import { Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal, ConfirmDialog } from '@/components/ui/Modal'
import { DataTable, type Column } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { FilterBar, Pagination, SearchInput } from '@/components/ui/SearchFilter'
import { useToast } from '@/components/ui/Toast'

const blank: ClientWrite = { name: '', contactEmail: '', contactPhone: '', companyName: '', status: 'active' }
const PAGE_SIZE = 8

export function AdminClients() {
  const repo = useRepository()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Client | null>(null)
  const [creating, setCreating] = useState(false)
  const [values, setValues] = useState<ClientWrite>(blank)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<Client | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const state = useAsync(async () => {
    const [clients, businesses, audits] = await Promise.all([
      repo.listClients(),
      repo.listBusinesses(),
      repo.listAudits(),
    ])
    return { clients, businesses, audits }
  }, [repo])

  const openCreate = () => {
    setValues(blank)
    setErrors({})
    setCreating(true)
  }

  const openEdit = (client: Client) => {
    setValues({
      name: client.name,
      contactEmail: client.contactEmail,
      contactPhone: client.contactPhone,
      companyName: client.companyName,
      status: client.status,
    })
    setErrors({})
    setEditing(client)
  }

  const save = async () => {
    const check = validateClient(values)
    setErrors(check.errors)
    if (!check.valid) return
    setBusy(true)
    try {
      if (editing) {
        await repo.updateClient(editing.id, values)
        toast.success('Client updated')
      } else {
        await repo.createClient(values)
        toast.success('Client created')
      }
      setCreating(false)
      setEditing(null)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the client.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await repo.deleteClient(deleting.id)
      toast.success('Client deleted')
      setDeleting(null)
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not delete the client.')
    } finally {
      setDeleteBusy(false)
    }
  }

  if (state.loading) return <LoadingBlock rows={6} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { clients, businesses, audits } = state.data ?? { clients: [], businesses: [], audits: [] }

  const filtered = clients.filter((client) => {
    const needle = query.toLowerCase()
    return (
      client.name.toLowerCase().includes(needle) ||
      client.companyName.toLowerCase().includes(needle) ||
      client.contactEmail.toLowerCase().includes(needle)
    )
  })
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const columns: Column<Client>[] = [
    {
      key: 'name',
      header: 'Client',
      render: (client) => (
        <div>
          <p className="font-medium text-ink">{client.companyName}</p>
          <p className="text-micro text-muted">{client.name} · {client.contactEmail}</p>
        </div>
      ),
    },
    {
      key: 'businesses',
      header: 'Businesses',
      render: (client) => (
        <div className="flex flex-wrap gap-1">
          {businesses
            .filter((business) => business.clientId === client.id)
            .map((business) => (
              <Link key={business.id} to={`/admin/businesses/${business.id}`} className="text-meta text-ink underline">
                {business.name}
              </Link>
            ))}
          {businesses.filter((business) => business.clientId === client.id).length === 0 ? (
            <span className="text-micro text-muted">None yet</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'audits',
      header: 'Audits',
      align: 'right',
      render: (client) => <span className="tabular text-meta">{audits.filter((audit) => audit.clientId === client.id).length}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (client) => (
        <Badge tone={client.status === 'active' ? 'success' : client.status === 'paused' ? 'warning' : 'neutral'}>
          {client.status}
        </Badge>
      ),
    },
    {
      key: 'created',
      header: 'Added',
      render: (client) => <span className="text-meta text-muted">{formatDate(client.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (client) => (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => openEdit(client)} className="text-meta font-medium text-ink underline">
            Edit
          </button>
          <button type="button" onClick={() => setDeleting(client)} className="text-meta font-medium text-critical underline">
            Delete
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Clients"
        description="Every client account on the platform and the businesses it owns."
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={openCreate}>
            New client
          </Button>
        }
      />

      <Card>
        <div className="p-4">
          <FilterBar>
            <SearchInput value={query} onChange={(value) => { setQuery(value); setPage(1) }} placeholder="Search clients" className="w-full sm:w-72" />
          </FilterBar>
          <DataTable
            columns={columns}
            rows={paged}
            rowKey={(client) => client.id}
            empty={<EmptyState title="No clients yet" description="Create the first client to start an engagement." />}
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
        </div>
      </Card>

      <Modal
        open={creating || !!editing}
        title={editing ? 'Edit client' : 'New client'}
        description="The client account owns one or more businesses and their private workspace."
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setCreating(false); setEditing(null) }} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void save()} loading={busy}>
              {editing ? 'Save changes' : 'Create client'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company name" htmlFor="client-company" required error={errors.companyName}>
            <Input id="client-company" value={values.companyName} onChange={(e) => setValues({ ...values, companyName: e.target.value })} invalid={!!errors.companyName} />
          </Field>
          <Field label="Contact name" htmlFor="client-name" required error={errors.name}>
            <Input id="client-name" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} invalid={!!errors.name} />
          </Field>
          <Field label="Contact email" htmlFor="client-email" required error={errors.contactEmail}>
            <Input id="client-email" type="email" value={values.contactEmail} onChange={(e) => setValues({ ...values, contactEmail: e.target.value })} invalid={!!errors.contactEmail} />
          </Field>
          <Field label="Contact phone" htmlFor="client-phone">
            <Input id="client-phone" value={values.contactPhone} onChange={(e) => setValues({ ...values, contactPhone: e.target.value })} />
          </Field>
          <Field label="Status" htmlFor="client-status">
            <Select id="client-status" value={values.status} onChange={(e) => setValues({ ...values, status: e.target.value as ClientWrite['status'] })}>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete client"
        message={`Deleting ${deleting?.companyName ?? 'this client'} removes their businesses, audits, documents and action items. This cannot be undone.`}
        confirmLabel="Delete client"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={deleteBusy}
      />
    </div>
  )
}
