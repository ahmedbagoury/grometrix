import { useEffect, useState } from 'react'
import type { Finding, FindingStatus } from '@/domain/types'
import { AUDIT_CATEGORIES, EFFORT_LABELS, EVIDENCE_LABELS, PRIORITY_LABELS, SERVICES } from '@/domain/constants'
import { validateFinding, type FieldErrors } from '@/domain/validation'
import type { FindingWrite } from '@/data/repository'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { DocumentEvidencePicker } from './DocumentEvidencePicker'

const empty: FindingWrite = {
  title: '',
  category: 'brand',
  problem: '',
  evidence: '',
  evidenceSource: 'client_provided',
  evidenceReference: '',
  impact: '',
  recommendation: '',
  priority: 'medium',
  effort: 'medium',
  expectedImpact: '',
  service: SERVICES[0],
}

function toWrite(initial: Finding | null | undefined, allowedCategories: Finding['category'][]): FindingWrite {
  if (!initial) return { ...empty, category: allowedCategories[0] ?? 'brand' }
  return {
    title: initial.title,
    category: initial.category,
    problem: initial.problem,
    evidence: initial.evidence,
    evidenceSource: initial.evidenceSource,
    evidenceReference: initial.evidenceReference,
    impact: initial.impact,
    recommendation: initial.recommendation,
    priority: initial.priority,
    effort: initial.effort,
    expectedImpact: initial.expectedImpact,
    service: initial.service,
  }
}

export function FindingEditor({
  open,
  initial,
  allowedCategories,
  onClose,
  onSave,
  onDelete,
  businessId,
}: {
  open: boolean
  initial?: Finding | null
  allowedCategories: Finding['category'][]
  onClose: () => void
  onSave: (values: FindingWrite) => Promise<void>
  onDelete?: () => Promise<void>
  /** When set, evidence can be quoted straight from this business's uploaded documents. */
  businessId?: string | null
}) {
  const initialValues = toWrite(initial, allowedCategories)
  const [values, setValues] = useState<FindingWrite>(initialValues)
  const [errors, setErrors] = useState<FieldErrors>({})

  // This editor stays mounted while its modal is closed, so the initial state above is
  // captured once. Re-sync whenever the modal opens or the target finding changes, otherwise
  // Edit opens blank and saving would wipe the finding's text.
  const syncKey = `${open ? 'open' : 'closed'}:${initial?.id ?? 'new'}`
  useEffect(() => {
    if (!open) return
    setValues(toWrite(initial, allowedCategories))
    setErrors({})
    // Only the identity of the open editor matters here, not every render of its parents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey])
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  const set = <K extends keyof FindingWrite>(key: K, value: FindingWrite[K]) =>
    setValues((current) => ({ ...current, [key]: value }))

  const submit = async () => {
    const check = validateFinding(values)
    setErrors(check.errors)
    if (!check.valid) return
    setBusy(true)
    try {
      await onSave(values)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={initial ? 'Edit finding' : 'New finding'}
      description="Every finding needs a problem, evidence, impact and a recommended action."
      onClose={onClose}
      size="lg"
      footer={
        <>
          {initial && onDelete ? (
            <Button variant="danger" onClick={() => void onDelete()} className="mr-auto">
              Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            Save finding
          </Button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Finding title" htmlFor="finding-title" required error={errors.title}>
            <Input id="finding-title" value={values.title} onChange={(e) => set('title', e.target.value)} invalid={!!errors.title} />
          </Field>
        </div>
        <Field label="Audit category" htmlFor="finding-category" required error={errors.category}>
          <Select id="finding-category" value={values.category} onChange={(e) => set('category', e.target.value as FindingWrite['category'])}>
            {AUDIT_CATEGORIES.filter((category) => allowedCategories.includes(category.key)).map((category) => (
              <option key={category.key} value={category.key}>
                {category.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="finding-priority" required>
          <Select id="finding-priority" value={values.priority} onChange={(e) => set('priority', e.target.value as FindingWrite['priority'])}>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="md:col-span-2">
          <Field label="What is the problem?" htmlFor="finding-problem" required error={errors.problem}>
            <Textarea id="finding-problem" value={values.problem} onChange={(e) => set('problem', e.target.value)} invalid={!!errors.problem} />
          </Field>
        </div>
        <Field label="Evidence source" htmlFor="finding-source" required error={errors.evidenceSource}>
          <Select
            id="finding-source"
            value={values.evidenceSource}
            onChange={(e) => set('evidenceSource', e.target.value as FindingWrite['evidenceSource'])}
          >
            {Object.entries(EVIDENCE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Where the evidence comes from" htmlFor="finding-reference" hint="URL, document name, export or call date">
          <Input id="finding-reference" value={values.evidenceReference} onChange={(e) => set('evidenceReference', e.target.value)} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Supporting evidence" htmlFor="finding-evidence" required error={errors.evidence}>
            <Textarea id="finding-evidence" value={values.evidence} onChange={(e) => set('evidence', e.target.value)} invalid={!!errors.evidence} />
          </Field>
          {businessId ? (
            <div className="mt-1 flex items-center gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
                Quote from a document
              </Button>
              <span className="text-micro text-muted">Uses the text read from the files uploaded for this business.</span>
            </div>
          ) : null}
        </div>
        <div className="md:col-span-2">
          <Field label="Why does it matter?" htmlFor="finding-impact" required error={errors.impact}>
            <Textarea id="finding-impact" value={values.impact} onChange={(e) => set('impact', e.target.value)} invalid={!!errors.impact} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="What should be done?" htmlFor="finding-recommendation" required error={errors.recommendation}>
            <Textarea
              id="finding-recommendation"
              value={values.recommendation}
              onChange={(e) => set('recommendation', e.target.value)}
              invalid={!!errors.recommendation}
            />
          </Field>
        </div>
        <Field label="Effort" htmlFor="finding-effort" required>
          <Select id="finding-effort" value={values.effort} onChange={(e) => set('effort', e.target.value as FindingWrite['effort'])}>
            {Object.entries(EFFORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Related service" htmlFor="finding-service">
          <Select id="finding-service" value={values.service} onChange={(e) => set('service', e.target.value)}>
            {SERVICES.map((service) => (
              <option key={service} value={service}>
                {service}
              </option>
            ))}
          </Select>
        </Field>
        <div className="md:col-span-2">
          <Field label="Expected business impact" htmlFor="finding-expected" required error={errors.expectedImpact}>
            <Textarea
              id="finding-expected"
              value={values.expectedImpact}
              onChange={(e) => set('expectedImpact', e.target.value)}
              invalid={!!errors.expectedImpact}
            />
          </Field>
        </div>
      </div>
      <DocumentEvidencePicker
        open={pickerOpen}
        businessId={businessId}
        onClose={() => setPickerOpen(false)}
        onPick={(excerpt, reference) => {
          const existing = values.evidence.trim()
          setValues((current) => ({
            ...current,
            evidence: existing ? `${existing}\n\n"${excerpt}"` : `"${excerpt}"`,
            evidenceReference: reference,
            evidenceSource: current.evidenceSource === 'missing' ? 'client_provided' : current.evidenceSource,
          }))
        }}
      />
    </Modal>
  )
}

export type { FindingStatus }
