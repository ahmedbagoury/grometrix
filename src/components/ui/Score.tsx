import { Info, TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/cn'
import { coverageBand, confidenceBand, scoreBand, type ScoreBand } from '@/domain/scoring'

const toneText: Record<ScoreBand['tone'], string> = {
  success: 'text-success',
  warning: 'text-warning',
  critical: 'text-critical',
  neutral: 'text-ink',
}

type BarTone = ScoreBand['tone'] | 'dark'

const toneBar: Record<BarTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  critical: 'bg-critical',
  neutral: 'bg-dark',
  dark: 'bg-dark',
}

export function ScoreIndicator({
  label,
  value,
  suffix = '',
  band,
  hint,
  delta,
  size = 'lg',
}: {
  label: string
  value: number | null
  suffix?: string
  band: ScoreBand
  hint: string
  delta?: number | null
  size?: 'lg' | 'sm'
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className="text-micro font-medium uppercase tracking-wide text-muted">{label}</span>
        <span className="group relative inline-flex">
          <Info size={13} className="text-muted/70" aria-hidden />
          <span className="pointer-events-none absolute left-1/2 top-5 z-10 w-56 -translate-x-1/2 rounded-btn bg-dark px-2.5 py-2 text-micro text-white opacity-0 shadow-pop transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            {hint}
          </span>
          <span className="sr-only">{hint}</span>
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className={cn('kpi tabular', size === 'lg' ? 'text-kpi' : 'text-section', value === null ? 'text-muted' : 'text-ink')}>
          {value === null ? '—' : value}
          {value === null ? '' : suffix}
        </span>
        {typeof delta === 'number' && delta !== 0 ? (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-micro font-medium tabular',
              delta > 0 ? 'text-success' : 'text-critical',
            )}
          >
            {delta > 0 ? <TrendingUp size={13} aria-hidden /> : <TrendingDown size={13} aria-hidden />}
            {delta > 0 ? '+' : ''}
            {delta}
          </span>
        ) : null}
      </div>
      <span className={cn('text-micro font-medium', toneText[band.tone])}>{band.label}</span>
    </div>
  )
}

export function ScoreTriple({
  healthScore,
  coverage,
  confidence,
  healthDelta,
}: {
  healthScore: number | null
  coverage: number
  confidence: number
  healthDelta?: number | null
}) {
  return (
    <div className="grid gap-6 sm:grid-cols-3">
      <ScoreIndicator
        label="Business Health Score"
        value={healthScore}
        band={scoreBand(healthScore)}
        delta={healthDelta ?? null}
        hint="Weighted average of the audit category scores, calculated only from criteria that carry evidence. Unassessed criteria are excluded, never counted as a pass or a fail."
      />
      <ScoreIndicator
        label="Data Coverage"
        value={coverage}
        suffix="%"
        band={coverageBand(coverage)}
        hint="60% share of the selected audit criteria that carry an assessment, plus 40% completeness of the business profile."
      />
      <ScoreIndicator
        label="Assessment Confidence"
        value={confidence}
        suffix="%"
        band={confidenceBand(confidence)}
        hint="How much of this assessment rests on real evidence: 40% criteria coverage plus 60% mean evidence quality of the findings (verified, client provided, assumption, missing)."
      />
    </div>
  )
}

export function ProgressBar({
  value,
  tone = 'dark',
  label,
  right,
}: {
  value: number | null
  tone?: BarTone
  label?: string
  right?: string
}) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div className="flex flex-col gap-1">
      {label || right ? (
        <div className="flex items-baseline justify-between gap-2 text-meta">
          <span className="text-ink">{label}</span>
          <span className="tabular text-muted">{right}</span>
        </div>
      ) : null}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
        <div className={cn('h-full rounded-full transition-all', toneBar[tone])} style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}
