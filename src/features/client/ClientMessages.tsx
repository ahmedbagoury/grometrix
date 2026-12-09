import { useEffect, useState } from 'react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { Field, Select } from '@/components/ui/Field'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { Comments } from '@/features/shared/Comments'

export function ClientMessages() {
  const repo = useRepository()
  const [auditId, setAuditId] = useState('')

  const state = useAsync(() => repo.listAudits(), [repo])

  useEffect(() => {
    if (!auditId && state.data?.length) setAuditId(state.data[0].id)
  }, [state.data, auditId])

  if (state.loading) return <LoadingBlock rows={4} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const audits = state.data ?? []

  if (audits.length === 0) {
    return (
      <div>
        <PageHeader title="Messages" />
        <Card>
          <EmptyState title="No conversations yet" description="Messages open up once an audit is published." />
        </Card>
      </div>
    )
  }

  const audit = audits.find((entry) => entry.id === auditId) ?? audits[0]

  return (
    <div>
      <PageHeader title="Messages" description="Questions, clarifications and requests, kept next to the audit they belong to." />

      <div className="mb-4 max-w-md">
        <Field label="Conversation" htmlFor="message-audit">
          <Select id="message-audit" value={audit.id} onChange={(event) => setAuditId(event.target.value)}>
            {audits.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Card>
        <CardHeader title={audit.title} description="Visible to you and your consultant." />
        <CardBody>
          <Comments entityType="audit" entityId={audit.id} businessId={audit.businessId} />
        </CardBody>
      </Card>
    </div>
  )
}
