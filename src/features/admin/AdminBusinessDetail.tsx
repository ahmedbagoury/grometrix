import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, FileText } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import { BusinessForm, type BusinessFormValues } from '@/features/shared/BusinessForm'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { AuditStatusBadge, PriorityBadge, ActionStatusBadge } from '@/components/ui/Badge'
import { DataTable, type Column } from '@/components/ui/Table'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { formatBytes, formatDate } from '@/domain/format'
import type { ActionItem, Audit, BusinessDocument } from '@/domain/types'
import { DOCUMENT_CATEGORY_LABELS } from '@/domain/constants'

export function AdminBusinessDetail() {
  const { businessId = '' } = useParams()
  const repo = useRepository()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const state = useAsync(async () => {
    const business = await repo.getBusiness(businessId)
    if (!business) throw new Error('Business not found')
    const [client, audits, documents, actions] = await Promise.all([
      repo.getClient(business.clientId),
      repo.listAuditsByBusiness(businessId),
      repo.listDocuments(businessId),
      repo.listActionItems(businessId),
    ])
    return { business, client, audits, documents, actions }
  }, [businessId, repo])

  if (state.loading) return <LoadingBlock rows={5} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  if (!state.data) return null
  const { business, client, audits, documents, actions } = state.data

  const save = async (values: BusinessFormValues) => {
    setBusy(true)
    try {
      await repo.updateBusiness(business.id, values)
      toast.success('Business updated')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save the business.')
    } finally {
      setBusy(false)
    }
  }

  const auditColumns: Column<Audit>[] = [
    {
      key: 'title',
      header: 'Audit',
      render: (audit) => (
        <Link to={`/admin/audits/${audit.id}`} className="font-medium text-ink underline">
          {audit.title}
        </Link>
      ),
    },
    { key: 'status', header: 'Status', render: (audit) => <AuditStatusBadge status={audit.status} /> },
    { key: 'published', header: 'Published', render: (audit) => <span className="text-meta text-muted">{formatDate(audit.publishedAt)}</span> },
  ]

  const documentColumns: Column<BusinessDocument>[] = [
    { key: 'file', header: 'File', render: (doc) => <span className="font-medium text-ink">{doc.filename}</span> },
    { key: 'category', header: 'Category', render: (doc) => <span className="text-meta text-muted">{DOCUMENT_CATEGORY_LABELS[doc.category]}</span> },
    { key: 'size', header: 'Size', align: 'right', render: (doc) => <span className="tabular text-meta">{formatBytes(doc.byteSize)}</span> },
    { key: 'date', header: 'Uploaded', render: (doc) => <span className="text-meta text-muted">{formatDate(doc.createdAt)}</span> },
  ]

  const actionColumns: Column<ActionItem>[] = [
    { key: 'title', header: 'Action', render: (item) => <span className="text-ink">{item.title}</span> },
    { key: 'priority', header: 'Priority', render: (item) => <PriorityBadge priority={item.priority} /> },
    { key: 'status', header: 'Status', render: (item) => <ActionStatusBadge status={item.status} /> },
    { key: 'due', header: 'Due', align: 'right', render: (item) => <span className="tabular text-meta">{item.dueDate || '—'}</span> },
  ]

  return (
    <div>
      <PageHeader
        title={business.name}
        description={`${business.industry} · ${client?.companyName ?? 'Client'}`}
        breadcrumb={
          <Link to="/admin/businesses" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft size={12} aria-hidden /> Businesses
          </Link>
        }
        actions={
          <Link
            to="/admin/audits"
            className="inline-flex h-10 items-center gap-2 rounded-btn border border-accent bg-accent px-4 text-body font-medium text-ink hover:bg-accent-hover"
          >
            <FileText size={16} aria-hidden /> New audit
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Audits" description="Every version stays available after publishing." />
          {audits.length === 0 ? (
            <EmptyState title="No audits yet" description="Create an audit to start assessing this business." />
          ) : (
            <DataTable columns={auditColumns} rows={audits} rowKey={(audit) => audit.id} />
          )}
        </Card>
        <Card>
          <CardHeader title="Documents" description="Private uploads for this business." />
          {documents.length === 0 ? (
            <EmptyState title="No documents" description="The client can upload files from their workspace." />
          ) : (
            <DataTable columns={documentColumns} rows={documents} rowKey={(doc) => doc.id} />
          )}
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Action items" description="Everything the business is working on." />
        {actions.length === 0 ? (
          <EmptyState title="No actions yet" description="Actions come from approved findings." />
        ) : (
          <DataTable columns={actionColumns} rows={actions} rowKey={(item) => item.id} />
        )}
      </Card>

      <div className="mt-6">
        <Card>
          <CardHeader title="Business profile" description="Edits here update the coverage component of every audit score." />
          <CardBody>
            <BusinessForm initial={business} submitting={busy} onSubmit={save} submitLabel="Save profile" />
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
