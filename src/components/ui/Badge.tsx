import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import {
  ACTION_STATUS_LABELS,
  AUDIT_STATUS_LABELS,
  EFFORT_LABELS,
  EVIDENCE_LABELS,
  FINDING_STATUS_LABELS,
  PRIORITY_LABELS,
} from '@/domain/constants'
import type { ActionStatus, AuditStatus, Effort, EvidenceSource, FindingStatus, Priority } from '@/domain/types'

type Tone = 'neutral' | 'success' | 'warning' | 'critical' | 'info' | 'accent' | 'dark'

const tones: Record<Tone, string> = {
  neutral: 'bg-canvas text-muted border-line',
  success: 'bg-success/10 text-success border-success/20',
  warning: 'bg-warning/10 text-warning border-warning/25',
  critical: 'bg-critical/10 text-critical border-critical/20',
  info: 'bg-info/10 text-info border-info/20',
  accent: 'bg-accent-soft text-accent-ink border-accent',
  dark: 'bg-dark text-white border-dark',
}

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-micro font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

const auditTone: Record<AuditStatus, Tone> = {
  draft: 'neutral',
  analyzing: 'info',
  under_review: 'warning',
  published: 'success',
  archived: 'neutral',
}

export function AuditStatusBadge({ status }: { status: AuditStatus }) {
  return <Badge tone={auditTone[status]}>{AUDIT_STATUS_LABELS[status]}</Badge>
}

const findingTone: Record<FindingStatus, Tone> = {
  ai_generated: 'info',
  consultant_reviewed: 'warning',
  approved: 'accent',
  published: 'success',
  client_acknowledged: 'success',
  resolved: 'neutral',
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  return <Badge tone={findingTone[status]}>{FINDING_STATUS_LABELS[status]}</Badge>
}

const priorityTone: Record<Priority, Tone> = {
  critical: 'critical',
  high: 'warning',
  medium: 'info',
  low: 'neutral',
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={priorityTone[priority]}>{PRIORITY_LABELS[priority]}</Badge>
}

const actionTone: Record<ActionStatus, Tone> = {
  not_started: 'neutral',
  in_progress: 'info',
  blocked: 'critical',
  done: 'success',
}

export function ActionStatusBadge({ status }: { status: ActionStatus }) {
  return <Badge tone={actionTone[status]}>{ACTION_STATUS_LABELS[status]}</Badge>
}

const evidenceTone: Record<EvidenceSource, Tone> = {
  verified: 'success',
  client_provided: 'info',
  assumption: 'warning',
  missing: 'critical',
}

export function EvidenceBadge({ source }: { source: EvidenceSource }) {
  return <Badge tone={evidenceTone[source]}>{EVIDENCE_LABELS[source]}</Badge>
}

export function EffortBadge({ effort }: { effort: Effort }) {
  return <Badge tone="neutral">{EFFORT_LABELS[effort]}</Badge>
}
