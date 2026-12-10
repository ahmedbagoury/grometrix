import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

// The document picker needs a signed-in session; it is not what this test covers.
vi.mock('@/features/shared/DocumentEvidencePicker', () => ({
  DocumentEvidencePicker: () => null,
}))
import { FindingEditor } from '@/features/shared/FindingEditor'
import type { Finding } from '@/domain/types'

const finding = (overrides: Partial<Finding> = {}): Finding => ({
  id: 'finding-1',
  auditId: 'audit-1',
  versionId: 'version-1',
  businessId: 'business-1',
  category: 'brand',
  title: 'Two logo lockups in circulation',
  problem: 'The packaging uses a different lockup from the website.',
  evidence: 'Brand guidelines page 4 shows the primary lockup.',
  evidenceSource: 'client_provided',
  evidenceReference: 'brand-guidelines.pdf (extracted text)',
  impact: 'Buyers cannot recognise the brand across touchpoints.',
  recommendation: 'Adopt one primary lockup and retire the others.',
  priority: 'high',
  effort: 'low',
  expectedImpact: 'Consistent recognition in stores and online.',
  service: 'Brand strategy',
  status: 'published',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
  ...overrides,
})

const renderEditor = (props: Partial<Parameters<typeof FindingEditor>[0]> = {}) => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  const onClose = vi.fn()
  const view = render(
    <FindingEditor
      open
      initial={finding()}
      allowedCategories={['brand', 'marketing']}
      onClose={onClose}
      onSave={onSave}
      {...props}
    />,
  )
  const field = (id: string) => view.container.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)
  return { ...view, onSave, onClose, field }
}

describe('FindingEditor', () => {
  it('shows the existing finding when the editor opens for an edit', async () => {
    // The editor is mounted while its modal is closed, then opened with a finding:
    // that is the sequence that used to open the form blank.
    const onSave = vi.fn().mockResolvedValue(undefined)
    const { rerender, container } = render(
      <FindingEditor open={false} initial={null} allowedCategories={['brand', 'marketing']} onClose={vi.fn()} onSave={onSave} />,
    )
    rerender(
      <FindingEditor open initial={finding()} allowedCategories={['brand', 'marketing']} onClose={vi.fn()} onSave={onSave} />,
    )
    const field = (id: string) => container.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)

    await waitFor(() => expect(field('finding-title')).toHaveValue(finding().title))
    expect(field('finding-problem')).toHaveValue(finding().problem)
    expect(field('finding-evidence')).toHaveValue(finding().evidence)
    expect(field('finding-reference')).toHaveValue(finding().evidenceReference)
    expect(field('finding-impact')).toHaveValue(finding().impact)
    expect(field('finding-recommendation')).toHaveValue(finding().recommendation)
    expect(field('finding-expected')).toHaveValue(finding().expectedImpact)
  })

  it('saves the loaded finding instead of an empty one', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    const { rerender, container } = render(
      <FindingEditor open={false} initial={null} allowedCategories={['brand', 'marketing']} onClose={vi.fn()} onSave={onSave} />,
    )
    rerender(
      <FindingEditor open initial={finding()} allowedCategories={['brand', 'marketing']} onClose={vi.fn()} onSave={onSave} />,
    )
    const field = (id: string) => container.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)

    await waitFor(() => expect(field('finding-title')).toHaveValue(finding().title))
    await userEvent.click(screen.getByRole('button', { name: /save finding/i }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave.mock.calls[0][0]).toMatchObject({
      title: finding().title,
      problem: finding().problem,
      evidence: finding().evidence,
      evidenceReference: finding().evidenceReference,
      impact: finding().impact,
      recommendation: finding().recommendation,
      expectedImpact: finding().expectedImpact,
    })
  })

  it('starts empty for a new finding', async () => {
    const { field } = renderEditor({ initial: null })

    await waitFor(() => expect(field('finding-title')).toHaveValue(''))
    expect(field('finding-evidence')).toHaveValue('')
    expect(field('finding-problem')).toHaveValue('')
  })

  it('loads the newly selected finding when the editor is reused', async () => {
    const second = finding({ id: 'finding-2', title: 'Packaging downtime', evidenceReference: 'ops-report.pdf (extracted text)' })
    const { rerender, onSave, field } = renderEditor()

    await waitFor(() => expect(field('finding-title')).toHaveValue(finding().title))

    rerender(
      <FindingEditor
        open
        initial={second}
        allowedCategories={['brand', 'marketing']}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )

    await waitFor(() => expect(field('finding-title')).toHaveValue(second.title))
    expect(field('finding-reference')).toHaveValue(second.evidenceReference)
  })
})
