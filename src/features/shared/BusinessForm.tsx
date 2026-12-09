import { useState } from 'react'
import type { Business } from '@/domain/types'
import { BUSINESS_STAGE_LABELS } from '@/domain/constants'
import { validateBusiness, type FieldErrors } from '@/domain/validation'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'

export type BusinessFormValues = Omit<Business, 'id' | 'createdAt' | 'updatedAt'>

export function emptyBusiness(clientId: string): BusinessFormValues {
  return {
    clientId,
    name: '',
    industry: '',
    businessType: '',
    businessModel: '',
    companySize: '',
    location: '',
    website: '',
    storeUrl: '',
    landingPages: '',
    socials: { linkedin: '', instagram: '', facebook: '', x: '', other: '' },
    description: '',
    productsServices: '',
    targetAudience: '',
    competitors: '',
    goals: '',
    stage: '',
  }
}

export function BusinessForm({
  initial,
  onSubmit,
  submitting,
  submitLabel = 'Save business',
  onCancel,
}: {
  initial: BusinessFormValues
  onSubmit: (values: BusinessFormValues) => Promise<void>
  submitting: boolean
  submitLabel?: string
  onCancel?: () => void
}) {
  const [values, setValues] = useState<BusinessFormValues>(initial)
  const [errors, setErrors] = useState<FieldErrors>({})

  const set = <K extends keyof BusinessFormValues>(key: K, value: BusinessFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }))

  const setSocial = (key: keyof BusinessFormValues['socials'], value: string) =>
    setValues((current) => ({ ...current, socials: { ...current.socials, [key]: value } }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const check = validateBusiness(values)
    setErrors(check.errors)
    if (!check.valid) return
    await onSubmit(values)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Business identity" description="What the business is and who it serves." />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field label="Business name" htmlFor="name" required error={errors.name}>
            <Input id="name" value={values.name} onChange={(e) => set('name', e.target.value)} invalid={!!errors.name} />
          </Field>
          <Field label="Industry" htmlFor="industry" required error={errors.industry}>
            <Input id="industry" value={values.industry} onChange={(e) => set('industry', e.target.value)} invalid={!!errors.industry} />
          </Field>
          <Field label="Business type" htmlFor="businessType" required error={errors.businessType} hint="Studio, SaaS, retailer, agency, manufacturer…">
            <Input id="businessType" value={values.businessType} onChange={(e) => set('businessType', e.target.value)} invalid={!!errors.businessType} />
          </Field>
          <Field label="Business model" htmlFor="businessModel" hint="B2B, B2C, B2B2C…">
            <Input id="businessModel" value={values.businessModel} onChange={(e) => set('businessModel', e.target.value)} />
          </Field>
          <Field label="Company size" htmlFor="companySize">
            <Input id="companySize" value={values.companySize} onChange={(e) => set('companySize', e.target.value)} placeholder="2-10 people" />
          </Field>
          <Field label="Location" htmlFor="location">
            <Input id="location" value={values.location} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <Field label="Business stage" htmlFor="stage">
            <Select id="stage" value={values.stage} onChange={(e) => set('stage', e.target.value as Business['stage'])}>
              <option value="">Not specified</option>
              {Object.entries(BUSINESS_STAGE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Main products or services" htmlFor="productsServices">
            <Input id="productsServices" value={values.productsServices} onChange={(e) => set('productsServices', e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Business description" htmlFor="description" required error={errors.description}>
              <Textarea id="description" value={values.description} onChange={(e) => set('description', e.target.value)} invalid={!!errors.description} />
            </Field>
          </div>
          <Field label="Target audience" htmlFor="targetAudience" required error={errors.targetAudience}>
            <Textarea id="targetAudience" value={values.targetAudience} onChange={(e) => set('targetAudience', e.target.value)} invalid={!!errors.targetAudience} />
          </Field>
          <Field label="Main competitors" htmlFor="competitors">
            <Textarea id="competitors" value={values.competitors} onChange={(e) => set('competitors', e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Business goals" htmlFor="goals" required error={errors.goals}>
              <Textarea id="goals" value={values.goals} onChange={(e) => set('goals', e.target.value)} invalid={!!errors.goals} />
            </Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Digital presence" description="Where the business can be found online." />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field label="Website" htmlFor="website" error={errors.website}>
            <Input id="website" value={values.website} onChange={(e) => set('website', e.target.value)} placeholder="https://" invalid={!!errors.website} />
          </Field>
          <Field label="Online store" htmlFor="storeUrl">
            <Input id="storeUrl" value={values.storeUrl} onChange={(e) => set('storeUrl', e.target.value)} placeholder="https://" />
          </Field>
          <Field label="Landing pages" htmlFor="landingPages" hint="One per line">
            <Textarea id="landingPages" value={values.landingPages} onChange={(e) => set('landingPages', e.target.value)} />
          </Field>
          <Field label="Other relevant links" htmlFor="socialsOther" hint="One per line">
            <Textarea id="socialsOther" value={values.socials.other} onChange={(e) => setSocial('other', e.target.value)} />
          </Field>
          <Field label="LinkedIn" htmlFor="linkedin">
            <Input id="linkedin" value={values.socials.linkedin} onChange={(e) => setSocial('linkedin', e.target.value)} />
          </Field>
          <Field label="Instagram" htmlFor="instagram">
            <Input id="instagram" value={values.socials.instagram} onChange={(e) => setSocial('instagram', e.target.value)} />
          </Field>
          <Field label="Facebook" htmlFor="facebook">
            <Input id="facebook" value={values.socials.facebook} onChange={(e) => setSocial('facebook', e.target.value)} />
          </Field>
          <Field label="X" htmlFor="x">
            <Input id="x" value={values.socials.x} onChange={(e) => setSocial('x', e.target.value)} />
          </Field>
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
