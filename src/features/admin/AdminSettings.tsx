import { useState } from 'react'
import { Database, KeyRound, RotateCcw, Scale } from 'lucide-react'
import { useRepository, useSession } from '@/app/session'
import { AUDIT_CATEGORIES, RATING_LABELS } from '@/domain/constants'
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { DataTable, type Column } from '@/components/ui/Table'

type CategoryRow = (typeof AUDIT_CATEGORIES)[number]

export function AdminSettings() {
  const { config, user } = useSession()
  const repo = useRepository()
  const toast = useToast()
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)

  const reset = async () => {
    setBusy(true)
    try {
      await repo.resetDemoData?.()
      toast.success('Demo data restored')
      setConfirmReset(false)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not reset the demo data.')
    } finally {
      setBusy(false)
    }
  }

  const weightColumns: Column<CategoryRow>[] = [
    { key: 'category', header: 'Category', render: (category) => <span className="font-medium text-ink">{category.label}</span> },
    { key: 'weight', header: 'Weight', align: 'right', render: (category) => <span className="tabular">{category.defaultWeight}%</span> },
    { key: 'criteria', header: 'Criteria', align: 'right', render: (category) => <span className="tabular">{category.criteria.length}</span> },
    {
      key: 'note',
      header: 'Note',
      render: (category) => (
        <span className="text-micro text-muted">
          {category.defaultWeight === 0 ? 'Informs the report, excluded from the health score by default' : 'Included in the health score'}
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader title="Settings" description="Platform configuration, scoring model and environment status." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Environment" description="Where the app is reading and writing data." />
          <CardBody className="flex flex-col gap-3 text-meta">
            <div className="flex items-center justify-between">
              <span className="text-muted">Data mode</span>
              <Badge tone={config.mode === 'demo' ? 'warning' : 'success'}>
                {config.mode === 'demo' ? 'Demo (local browser data)' : 'Supabase'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Signed in as</span>
              <span className="text-ink">{user?.email}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Supabase URL</span>
              <span className="font-mono text-micro text-ink">{config.supabaseUrl || 'not configured'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">AI function</span>
              <span className="font-mono text-micro text-ink">{config.aiFunctionUrl || 'manual mode'}</span>
            </div>
            <p className="flex items-start gap-2 rounded-btn bg-canvas px-3 py-2 text-micro text-muted">
              <KeyRound size={14} className="mt-0.5 shrink-0" aria-hidden />
              Only the anon key ever reaches the browser. The service role key is never used by the frontend, and no secret is
              committed to the repository.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Demo data" description="Demo mode keeps its records in this browser only." />
          <CardBody className="flex flex-col gap-3">
            <p className="text-meta text-muted">
              Resetting restores the seeded demo clients, businesses, audits and findings. It does not touch any Supabase
              project.
            </p>
            <div>
              <Button
                variant="secondary"
                icon={<RotateCcw size={16} aria-hidden />}
                onClick={() => setConfirmReset(true)}
                disabled={config.mode !== 'demo'}
              >
                Reset demo data
              </Button>
            </div>
            {config.mode !== 'demo' ? <p className="text-micro text-muted">Available in demo mode only.</p> : null}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Scoring model"
          description="Weights are configuration, not constants: they can change without touching the calculation code."
        />
        <DataTable columns={weightColumns} rows={AUDIT_CATEGORIES} rowKey={(category) => category.key} />
        <CardBody className="border-t border-line text-micro text-muted">
          <p className="flex items-start gap-2">
            <Scale size={14} className="mt-0.5 shrink-0" aria-hidden />
            Criteria are rated {Object.entries(RATING_LABELS).map(([value, label]) => `${value} (${label})`).join(', ')}. A
            category needs at least half of its criteria assessed before it is scored. Unassessed criteria never count as a
            pass or a fail: they reduce Data Coverage instead. See docs/SCORING.md.
          </p>
        </CardBody>
      </Card>

      <Card className="mt-6">
        <CardHeader title="Database" description="Schema, migrations and policies ship in the repository." />
        <CardBody className="flex flex-col gap-2 text-meta text-muted">
          <p className="flex items-center gap-2">
            <Database size={14} aria-hidden /> supabase/migrations: tables, indexes, row level security, storage policies and the
            publish/version functions.
          </p>
          <p>
            {config.mode === 'demo'
              ? 'This build has no Supabase project configured yet, so the app runs on the demo adapter.'
              : 'This build is connected to a Supabase project.'}
          </p>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data"
        message="This replaces all demo records in this browser with the seeded demo data."
        confirmLabel="Reset data"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => void reset()}
        loading={busy}
      />
    </div>
  )
}
