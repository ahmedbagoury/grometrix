import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CalendarClock, ListChecks } from 'lucide-react'
import { useRepository } from '@/app/session'
import { useAsync } from '@/lib/useAsync'
import { useClientScope } from './useClientScope'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { ScoreTriple, ProgressBar } from '@/components/ui/Score'
import { PriorityBadge, ActionStatusBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/States'
import { formatDate } from '@/domain/format'
import { scoreBand } from '@/domain/scoring'

export function ClientOverview() {
  const repo = useRepository()
  const scope = useClientScope()
  const actions = useAsync(
    async () => (scope.data?.business ? repo.listActionItems(scope.data.business.id) : []),
    [scope.data?.business?.id, repo],
  )

  if (scope.loading) return <LoadingBlock rows={5} />
  if (scope.error) return <ErrorState message={scope.error} onRetry={scope.reload} />
  if (!scope.data) return null

  const { business, latestVersion, previousVersion, audits } = scope.data
  if (!business) {
    return (
      <div>
        <PageHeader title="Welcome" description="Your workspace is being set up." />
        <Card>
          <EmptyState title="No business yet" description="Your consultant will add your business profile shortly." />
        </Card>
      </div>
    )
  }

  const items = actions.data ?? []
  const open = items.filter((item) => item.status !== 'done')
  const done = items.length - open.length
  const progress = items.length === 0 ? 0 : Math.round((done / items.length) * 100)

  return (
    <div>
      <PageHeader
        title={business.name}
        description="Your business health, the latest assessment and what to do next."
        actions={
          <Link
            to="/workspace/audits"
            className="inline-flex h-10 items-center gap-2 rounded-btn border border-accent bg-accent px-4 text-body font-medium text-ink hover:bg-accent-hover"
          >
            View audit <ArrowRight size={16} aria-hidden />
          </Link>
        }
      />

      {!latestVersion ? (
        <Card>
          <EmptyState
            title="No published audit yet"
            description="Your assessment will appear here as soon as your consultant publishes it."
            icon={<CalendarClock size={18} />}
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader
              title="Business health"
              description={`Version ${latestVersion.version} · assessed ${formatDate(latestVersion.createdAt)}`}
            />
            <CardBody>
              <ScoreTriple
                healthScore={latestVersion.scores.healthScore}
                coverage={latestVersion.scores.coverage}
                confidence={latestVersion.scores.confidence}
                healthDelta={
                  previousVersion && latestVersion.scores.healthScore !== null && previousVersion.scores.healthScore !== null
                    ? latestVersion.scores.healthScore - previousVersion.scores.healthScore
                    : null
                }
              />
              <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                {latestVersion.scores.categories
                  .filter((category) => category.state !== 'not_selected')
                  .map((category) => (
                    <ProgressBar
                      key={category.key}
                      label={category.label}
                      value={category.score}
                      tone={scoreBand(category.score).tone}
                      right={
                        category.state === 'insufficient_data'
                          ? 'Not enough evidence yet'
                          : category.score === null
                            ? '—'
                            : `${category.score}`
                      }
                    />
                  ))}
              </div>
            </CardBody>
          </Card>

          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader title="Action plan progress" description={`${done} of ${items.length} actions complete`} />
              <CardBody className="flex flex-col gap-3">
                <ProgressBar value={progress} tone={progress >= 60 ? 'success' : progress >= 30 ? 'warning' : 'critical'} right={`${progress}%`} />
                {open.slice(0, 4).map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-2 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                    <div>
                      <p className="text-meta font-medium text-ink">{item.title}</p>
                      <p className="text-micro text-muted">Due {item.dueDate || 'not set'}</p>
                    </div>
                    <ActionStatusBadge status={item.status} />
                  </div>
                ))}
                {items.length === 0 ? <EmptyState title="No actions yet" description="Recommendations become actions once approved." /> : null}
                <Link to="/workspace/action-plan" className="text-meta font-medium text-ink underline">
                  Open the action plan
                </Link>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Latest assessment" description={audits[0]?.title ?? 'Audit'} />
              <CardBody className="flex flex-col gap-2 text-meta">
                <p className="text-muted">{audits[0]?.summary || 'No scope note recorded.'}</p>
                <p className="flex items-center gap-1.5 text-micro text-muted">
                  <CalendarClock size={13} aria-hidden /> Published {formatDate(audits[0]?.publishedAt)}
                </p>
                <p className="flex items-center gap-1.5 text-micro text-muted">
                  <ListChecks size={13} aria-hidden /> {latestVersion.scores.findingsCount} findings on this version
                </p>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {latestVersion && latestVersion.scores.findingsCount > 0 ? (
        <Card className="mt-6">
          <CardHeader title="Priority recommendations" description="Start with the critical and high items." />
          <CardBody>
            <ul className="flex flex-col gap-2">
              {open
                .filter((item) => item.priority === 'critical' || item.priority === 'high')
                .slice(0, 5)
                .map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                    <span className="text-meta text-ink">{item.title}</span>
                    <span className="flex items-center gap-2">
                      <PriorityBadge priority={item.priority} />
                      <Link to="/workspace/recommendations" className="text-micro font-medium text-ink underline">
                        Review
                      </Link>
                    </span>
                  </li>
                ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      {latestVersion && latestVersion.scores.confidence < 45 ? (
        <div className="mt-6 flex items-start gap-2 rounded-card border border-warning/30 bg-warning/5 px-4 py-3 text-meta text-ink">
          <AlertTriangle size={16} className="mt-0.5 text-warning" aria-hidden />
          <p>
            Assessment confidence is low because some evidence is still missing. Adding documents or details in your business
            profile raises the quality of the next assessment.
          </p>
        </div>
      ) : null}
    </div>
  )
}
