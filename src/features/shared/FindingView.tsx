import { useState } from 'react'
import { CheckCircle2, FileSearch, Lightbulb, ShieldQuestion, Target } from 'lucide-react'
import type { Finding, FindingStatus } from '@/domain/types'
import { CATEGORY_MAP, FINDING_STATUS_LABELS } from '@/domain/constants'
import { EvidenceBadge, EffortBadge, FindingStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Card } from '@/components/ui/Card'
import { Comments } from './Comments'

const STATUS_FLOW: FindingStatus[] = [
  'ai_generated',
  'consultant_reviewed',
  'approved',
  'published',
  'client_acknowledged',
  'resolved',
]

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h5 className="flex items-center gap-1.5 text-micro font-medium uppercase tracking-wide text-muted">
        {icon}
        {title}
      </h5>
      <p className="whitespace-pre-line text-body text-ink/90">{children}</p>
    </div>
  )
}

export function FindingView({
  finding,
  role,
  onStatusChange,
  onEdit,
}: {
  finding: Finding
  role: 'admin' | 'client'
  onStatusChange?: (status: FindingStatus) => Promise<void>
  onEdit?: () => void
}) {
  const [busy, setBusy] = useState(false)
  const category = CATEGORY_MAP[finding.category]

  const changeStatus = async (status: FindingStatus) => {
    if (!onStatusChange) return
    setBusy(true)
    try {
      await onStatusChange(status)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-micro font-medium uppercase tracking-wide text-muted">{category.shortLabel}</span>
          <PriorityBadge priority={finding.priority} />
          <EvidenceBadge source={finding.evidenceSource} />
          <FindingStatusBadge status={finding.status} />
        </div>
        <h3 className="mt-2 text-card">{finding.title}</h3>
      </div>

      <div className="grid gap-5 px-5 py-4 md:grid-cols-2">
        <Section title="The problem" icon={<ShieldQuestion size={13} aria-hidden />}>
          {finding.problem}
        </Section>
        <Section title="Why it matters" icon={<Target size={13} aria-hidden />}>
          {finding.impact}
        </Section>
        <Section title="Evidence" icon={<FileSearch size={13} aria-hidden />}>
          {finding.evidence || 'No evidence recorded.'}
          {finding.evidenceReference ? (
            <span className="mt-1 block text-micro text-muted">Source: {finding.evidenceReference}</span>
          ) : null}
        </Section>
        <Section title="Recommended action" icon={<Lightbulb size={13} aria-hidden />}>
          {finding.recommendation}
        </Section>
      </div>

      <div className="grid gap-3 border-t border-line bg-canvas/50 px-5 py-3 sm:grid-cols-3">
        <div>
          <p className="text-micro uppercase tracking-wide text-muted">Expected impact</p>
          <p className="text-meta text-ink">{finding.expectedImpact}</p>
        </div>
        <div>
          <p className="text-micro uppercase tracking-wide text-muted">Effort</p>
          <div className="mt-0.5">
            <EffortBadge effort={finding.effort} />
          </div>
        </div>
        <div>
          <p className="text-micro uppercase tracking-wide text-muted">Related service</p>
          <p className="text-meta text-ink">{finding.service || 'Not specified'}</p>
        </div>
      </div>

      <div className="border-t border-line px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-micro uppercase tracking-wide text-muted">Status</span>
            {role === 'admin' && onStatusChange ? (
              <Select
                value={finding.status}
                onChange={(event) => void changeStatus(event.target.value as FindingStatus)}
                disabled={busy}
                aria-label="Finding status"
                className="h-8 w-48 py-1 text-meta"
              >
                {STATUS_FLOW.map((status) => (
                  <option key={status} value={status}>
                    {FINDING_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            ) : (
              <FindingStatusBadge status={finding.status} />
            )}
          </div>
          <div className="flex items-center gap-2">
            {role === 'admin' && onEdit ? (
              <Button size="sm" variant="secondary" onClick={onEdit}>
                Edit finding
              </Button>
            ) : null}
            {role === 'client' && finding.status === 'published' && onStatusChange ? (
              <Button
                size="sm"
                variant="secondary"
                icon={<CheckCircle2 size={15} aria-hidden />}
                onClick={() => void changeStatus('client_acknowledged')}
                loading={busy}
              >
                Acknowledge
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-4">
          <Comments entityType="finding" entityId={finding.id} businessId={finding.businessId} />
        </div>
      </div>
    </Card>
  )
}
