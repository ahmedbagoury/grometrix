import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import type { ActionItem, Finding } from '@/domain/types'
import { CATEGORY_MAP } from '@/domain/constants'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { EffortBadge, EvidenceBadge, PriorityBadge } from '@/components/ui/Badge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'

export function ClientRecommendations() {
  const repo = useRepository()
  const toast = useToast()
  const [tab, setTab] = useState<'open' | 'accepted' | 'declined'>('open')

  const state = useAsync(async () => {
    const audits = await repo.listAudits()
    const versions = (await Promise.all(audits.map((audit) => repo.listVersions(audit.id)))).flat()
    const findings = (
      await Promise.all(
        versions
          .filter((version) => version.publishedAt !== null)
          .map((version) => repo.listFindings(version.id)),
      )
    ).flat()
    const actions = await repo.listActionItems()
    return { findings, actions }
  }, [repo])

  if (state.loading) return <LoadingBlock rows={5} />
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />
  const { findings, actions } = state.data ?? { findings: [], actions: [] }

  const decision = (finding: Finding): ActionItem | undefined =>
    actions.find((item) => item.findingId === finding.id)

  const decide = async (finding: Finding, accepted: boolean) => {
    const item = decision(finding)
    if (!item) {
      toast.error('This recommendation has no action attached yet. Ask your consultant to add one.')
      return
    }
    try {
      await repo.updateActionItem(item.id, { accepted })
      toast.success(accepted ? 'Recommendation accepted' : 'Recommendation declined')
      state.reload()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not record your decision.')
    }
  }

  const groups = {
    open: findings.filter((finding) => decision(finding)?.accepted === null || decision(finding) === undefined),
    accepted: findings.filter((finding) => decision(finding)?.accepted === true),
    declined: findings.filter((finding) => decision(finding)?.accepted === false),
  }
  const visible = groups[tab]

  return (
    <div>
      <PageHeader
        title="Recommendations"
        description="What the assessment recommends, and what it would take. Accept what you want to act on."
      />

      <Tabs
        items={[
          { key: 'open', label: 'Awaiting your decision', count: groups.open.length },
          { key: 'accepted', label: 'Accepted', count: groups.accepted.length },
          { key: 'declined', label: 'Declined', count: groups.declined.length },
        ]}
        active={tab}
        onChange={(key) => setTab(key as typeof tab)}
      />

      <TabPanel>
        {visible.length === 0 ? (
          <Card>
            <EmptyState
              title="Nothing here"
              description={
                tab === 'open'
                  ? 'You have decided on every recommendation so far.'
                  : 'Recommendations you decide on appear in this tab.'
              }
            />
          </Card>
        ) : (
          <div className="flex flex-col gap-4">
            {visible.map((finding) => {
              const item = decision(finding)
              return (
                <Card key={finding.id}>
                  <CardHeader
                    title={finding.title}
                    description={`${CATEGORY_MAP[finding.category].label} · ${finding.service}`}
                    action={
                      <div className="flex flex-wrap items-center gap-2">
                        <PriorityBadge priority={finding.priority} />
                        <EffortBadge effort={finding.effort} />
                        <EvidenceBadge source={finding.evidenceSource} />
                      </div>
                    }
                  />
                  <CardBody className="flex flex-col gap-3">
                    <div>
                      <p className="text-micro uppercase tracking-wide text-muted">Recommended action</p>
                      <p className="text-body text-ink">{finding.recommendation}</p>
                    </div>
                    <div>
                      <p className="text-micro uppercase tracking-wide text-muted">Expected impact</p>
                      <p className="text-meta text-ink">{finding.expectedImpact}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex items-center gap-2 text-micro text-muted">
                        {item ? (
                          <Badge tone={item.accepted === true ? 'success' : item.accepted === false ? 'neutral' : 'warning'}>
                            {item.accepted === true ? 'Accepted' : item.accepted === false ? 'Declined' : 'Awaiting your decision'}
                          </Badge>
                        ) : (
                          <span>No action attached yet</span>
                        )}
                        <Link to={`/workspace/audits`} className="underline">
                          Read the full finding
                        </Link>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<X size={14} aria-hidden />}
                          onClick={() => void decide(finding, false)}
                          disabled={!item}
                        >
                          Decline
                        </Button>
                        <Button size="sm" icon={<Check size={14} aria-hidden />} onClick={() => void decide(finding, true)} disabled={!item}>
                          Accept
                        </Button>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              )
            })}
          </div>
        )}
      </TabPanel>
    </div>
  )
}
