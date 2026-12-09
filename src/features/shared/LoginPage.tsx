import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useSession } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Card } from '@/components/ui/Card'

export function LoginPage() {
  const { config, demoUsers, signInDemo, signIn } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas lg:flex-row">
      <div className="flex flex-1 flex-col justify-between bg-dark px-8 py-10 text-white lg:px-14">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-accent text-[14px] font-bold text-ink">
            G
          </span>
          <span className="text-[16px] font-semibold tracking-[0.08em]">GROMETRIX</span>
        </div>
        <div className="max-w-md py-16">
          <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em]">
            Measure better.
            <br />
            Grow smarter.
          </h1>
          <p className="mt-4 text-[14px] leading-6 text-white/70">
            Business intelligence, audits and growth planning in one workspace: evidence-based findings,
            prioritised recommendations, and action plans a business can actually follow.
          </p>
          <ul className="mt-8 space-y-2.5 text-[13px] text-white/60">
            <li>Business Health Score, Data Coverage and Confidence kept separate.</li>
            <li>Every finding carries its evidence and its source.</li>
            <li>Client workspaces isolated by row level security.</li>
          </ul>
        </div>
        <p className="text-[12px] text-white/35">Consultant-managed platform · Phase 1</p>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h2 className="text-section">Sign in</h2>
          <p className="mt-1 text-meta text-muted">
            {config.mode === 'demo'
              ? 'This build is not connected to Supabase, so it runs on demo data stored in this browser.'
              : 'Use the account your consultant created for you.'}
          </p>

          {config.mode === 'demo' ? (
            <Card className="mt-6">
              <div className="border-b border-line px-4 py-3">
                <p className="text-meta font-medium text-ink">Demo accounts</p>
                <p className="mt-0.5 text-micro text-muted">
                  Demo mode is a preview, not authentication. Real sign-in needs a Supabase project.
                </p>
              </div>
              <div className="divide-y divide-line">
                {demoUsers.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => signInDemo(user.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-canvas"
                  >
                    <span>
                      <span className="block text-meta font-medium text-ink">{user.fullName}</span>
                      <span className="block text-micro text-muted">
                        {user.email} · {user.role === 'admin' ? 'Consultant' : 'Client'}
                      </span>
                    </span>
                    <ArrowRight size={16} className="text-muted" aria-hidden />
                  </button>
                ))}
              </div>
            </Card>
          ) : (
            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <Field label="Email" htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </Field>
              <Field label="Password" htmlFor="password" required>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </Field>
              {error ? (
                <p role="alert" className="text-meta text-critical">
                  {error}
                </p>
              ) : null}
              <Button type="submit" loading={busy}>
                Sign in
              </Button>
              <p className="flex items-start gap-1.5 text-micro text-muted">
                <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden />
                Accounts are created by the consultant. There is no public sign-up in Phase 1.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
