import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useRepository, useSession } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import { BusinessForm, type BusinessFormValues } from '@/features/shared/BusinessForm'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { profileCompleteness } from '@/domain/scoring'
import { ProgressBar } from '@/components/ui/Score'
import { competitorSummary } from '@/domain/competitors'
import type { Competitor } from '@/domain/types'

export function ClientProfile() {
  const repo = useRepository()
  const { user } = useSession()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [contactBusy, setContactBusy] = useState(false)

  const state = useAsync(async () => {
    const businesses = await repo.listBusinesses()
    const business = businesses[0] ?? null
    const client = user?.clientId ? await repo.getClient(user.clientId) : null
    const competitors: Competitor[] = business ? await repo.listCompetitors(business.id) : []
    return { business, client, competitors }
  }, [repo, user?.clientId])

  const [contact, setContact] = useState({ contactEmail: '', contactPhone: '' })

  if (state.loading) return <LoadingBlock rows={5} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { business, client, competitors } = state.data ?? { business: null, client: null, competitors: [] }

  if (!business) {
    return (
      <div>
        <PageHeader title="Business profile" />
        <Card>
          <EmptyState title="No business profile yet" description="Your consultant will add it for you." />
        </Card>
      </div>
    )
  }

  const save = async (values: BusinessFormValues) => {
    setBusy(true)
    try {
      await repo.updateBusiness(business.id, values)
      toast.success('Business information saved')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save your business information.')
    } finally {
      setBusy(false)
    }
  }

  const saveContact = async () => {
    if (!client) return
    setContactBusy(true)
    try {
      await repo.updateClient(client.id, {
        contactEmail: contact.contactEmail || client.contactEmail,
        contactPhone: contact.contactPhone || client.contactPhone,
      })
      toast.success('Contact details saved')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save your contact details.')
    } finally {
      setContactBusy(false)
    }
  }

  const completeness = profileCompleteness(business)

  return (
    <div>
      <PageHeader
        title="Business profile"
        description="Keep this current: it feeds the coverage side of every assessment. Editing it never changes a published audit."
      />

      <Card className="mb-6">
        <CardBody className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-card">Profile completeness</p>
              <p className="text-meta text-muted">
                {completeness}% of the fields your consultant uses for assessment are filled in.
              </p>
            </div>
            <span className="text-kpi tabular">{completeness}%</span>
          </div>
          <ProgressBar value={completeness} tone={completeness >= 80 ? 'success' : completeness >= 50 ? 'warning' : 'critical'} />
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader
          title="Competitors"
          description="Maintained by your consultant, so it stays current without you chasing it."
          action={
            <Link to="/workspace/competitors" className="text-meta text-ink underline">
              View the set
            </Link>
          }
        />
        <CardBody>
          <p className="text-meta text-ink">{competitorSummary(business, competitors)}</p>
          <p className="mt-1 text-micro text-muted">
            Your consultant records each competitor's website, social profiles and analysis, and keeps the market estimate up to date.
          </p>
        </CardBody>
      </Card>

      <BusinessForm initial={business} submitting={busy} onSubmit={save} submitLabel="Save business information" role="client" />

      {client ? (
        <Card className="mt-6">
          <CardHeader title="Your contact details" description="Used for notifications about your audits." />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" htmlFor="contact-email">
              <Input
                id="contact-email"
                type="email"
                defaultValue={client.contactEmail}
                onChange={(event) => setContact((current) => ({ ...current, contactEmail: event.target.value }))}
              />
            </Field>
            <Field label="Phone" htmlFor="contact-phone">
              <Input
                id="contact-phone"
                defaultValue={client.contactPhone}
                onChange={(event) => setContact((current) => ({ ...current, contactPhone: event.target.value }))}
              />
            </Field>
            <div className="sm:col-span-2 flex justify-end">
              <Button onClick={() => void saveContact()} loading={contactBusy}>
                Save contact details
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}
    </div>
  )
}
