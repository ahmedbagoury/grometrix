import { useMemo, useState } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { addAudienceLine, audienceGaps, suggestAudienceSegments, type AudienceContext } from '@/domain/audience'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Textarea } from '@/components/ui/Field'

/**
 * Target audience input with help. The client's own words stay the value; the
 * suggestions are rules over the profile, each with the reason it was made, and the
 * checklist shows what the current text does not say yet. Nothing here writes a fact
 * the business has not given.
 */
export function AudienceField({
  value,
  onChange,
  business,
  error,
}: {
  value: string
  onChange: (next: string) => void
  business: AudienceContext | null | undefined
  error?: string
}) {
  const [showAll, setShowAll] = useState(false)
  const suggestions = useMemo(() => suggestAudienceSegments(business), [business])
  const gaps = useMemo(() => audienceGaps(value), [value])
  const missing = gaps.filter((gap) => !gap.present)
  const visible = showAll ? suggestions : suggestions.slice(0, 4)

  return (
    <div className="flex flex-col gap-3">
      <Field
        label="Target audience"
        htmlFor="targetAudience"
        required
        error={error}
        hint="One segment per line. Add the role, the area, why they buy and how often."
      >
        <Textarea id="targetAudience" value={value} onChange={(event) => onChange(event.target.value)} invalid={!!error} />
      </Field>

      {suggestions.length > 0 ? (
        <div className="rounded-card border border-line bg-canvas p-3">
          <div className="flex items-center gap-2">
            <Sparkles size={14} aria-hidden className="text-muted" />
            <p className="text-meta font-medium text-ink">Suggested segments</p>
          </div>
          <p className="mt-1 text-micro text-muted">
            Built from the profile fields already filled in. Add one and edit it; they are prompts, not findings.
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {visible.map((suggestion) => (
              <li key={suggestion.id} className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-meta text-ink">{suggestion.label}</p>
                  <p className="text-micro text-muted">{suggestion.rationale}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  icon={<Plus size={14} aria-hidden />}
                  onClick={() => onChange(addAudienceLine(value, suggestion.label))}
                >
                  Add
                </Button>
              </li>
            ))}
          </ul>
          {suggestions.length > 4 ? (
            <button type="button" className="mt-2 text-micro text-muted underline" onClick={() => setShowAll((current) => !current)}>
              {showAll ? 'Show fewer' : `Show ${suggestions.length - 4} more`}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-micro text-muted">What the text covers:</span>
        {gaps.map((gap) => (
          <Badge key={gap.key} tone={gap.present ? 'success' : 'neutral'}>
            {gap.label}
          </Badge>
        ))}
      </div>
      {missing.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {missing.map((gap) => (
            <li key={gap.key} className="text-micro text-muted">
              <span className="text-ink">{gap.label}:</span> {gap.question}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-micro text-success">All five checks are covered by the current text.</p>
      )}
    </div>
  )
}
