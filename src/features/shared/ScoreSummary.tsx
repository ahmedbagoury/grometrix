import type { AuditVersion } from '@/domain/types'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ProgressBar, ScoreTriple } from '@/components/ui/Score'
import { EvidenceDonut } from '@/components/ui/charts'
import { scoreBand } from '@/domain/scoring'
import { formatDateTime } from '@/domain/format'

export function ScoreSummary({
  version,
  previous,
  title = 'Assessment',
}: {
  version: AuditVersion
  previous?: AuditVersion | null
  title?: string
}) {
  const delta =
    version.scores.healthScore !== null && previous?.scores.healthScore !== null && previous
      ? version.scores.healthScore - (previous.scores.healthScore ?? 0)
      : null

  return (
    <Card>
      <CardHeader
        title={title}
        description={`Version ${version.version} · computed ${formatDateTime(version.scores.computedAt)}`}
      />
      <CardBody className="flex flex-col gap-5">
        <ScoreTriple
          healthScore={version.scores.healthScore}
          coverage={version.scores.coverage}
          confidence={version.scores.confidence}
          healthDelta={delta}
        />
        <div className="grid gap-5 border-t border-line pt-4 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <p className="text-micro font-medium uppercase tracking-wide text-muted">Category scores</p>
            {version.scores.categories
              .filter((category) => category.state !== 'not_selected')
              .map((category) => (
                <ProgressBar
                  key={category.key}
                  label={`${category.label} · ${category.weight}%`}
                  value={category.score}
                  tone={scoreBand(category.score).tone}
                  right={
                    category.state === 'insufficient_data'
                      ? `Insufficient data (${category.assessed}/${category.total})`
                      : category.score === null
                        ? '—'
                        : `${category.score}`
                  }
                />
              ))}
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-micro font-medium uppercase tracking-wide text-muted">Evidence behind the findings</p>
            <EvidenceDonut mix={version.scores.evidenceMix} />
            <p className="text-micro text-muted">
              {version.scores.findingsCount} finding{version.scores.findingsCount === 1 ? '' : 's'} on this version ·
              profile completeness {version.scores.profileCompleteness}%
            </p>
          </div>
        </div>
      </CardBody>
    </Card>
  )
}
