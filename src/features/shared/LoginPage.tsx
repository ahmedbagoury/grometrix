import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useSession } from '@/app/session'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Card } from '@/components/ui/Card'

/**
 * The front door.
 *
 * On a phone the sign-in form comes first, because the point of this screen is
 * to get in and start reading a site. The pitch sits below it, on the dark
 * panel, and every line of text on that panel carries its own colour so it
 * stays readable against the dark background: white for the headline (15.6:1),
 * white/80 for the body (10.4:1), white/75 for the list (9.3:1), white/60 for
 * the footer line (6.5:1). Green is the accent and only the accent: the action
 * button and status marks. The brand tile is neutral, not a lime sticker.
 */
export function LoginPage() {
  const { config, demoUsers, signInDemo, signIn } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password, remember)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas lg:flex-row">
      {/* Sign in first on a phone: the field and the button above the fold. */}
      <div className="order-1 flex flex-1 justify-center px-6 pb-10 pt-6 lg:order-2 lg:items-center lg:py-12">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-dark text-[14px] font-bold text-white">
              G
            </span>
            <span className="text-[15px] font-semibold tracking-[0.08em] text-ink">GROMETRIX</span>
          </div>
          <h2 className="text-section text-ink">Sign in</h2>
          <p className="mt-1 text-meta text-ink/70">
            {config.mode === 'demo'
              ? 'This build is not connected to Supabase, so it runs on demo data stored in this browser.'
              : 'Use the account your consultant created for you.'}
          </p>

          {config.mode === 'demo' ? (
            <Card className="mt-6">
              <div className="border-b border-line px-4 py-3">
                <p className="text-meta font-medium text-ink">Demo accounts</p>
                <p className="mt-0.5 text-micro text-ink/70">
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
                      <span className="block text-micro text-ink/70">
                        {user.email} · {user.role === 'admin' ? 'Consultant' : 'Client'}
                      </span>
                    </span>
                    <ArrowRight size={16} className="text-ink/60" aria-hidden />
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
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="pr-12"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    aria-controls="password"
                    className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-btn text-ink/70 hover:text-ink"
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                  </button>
                </div>
              </Field>
              {error ? (
                <p role="alert" className="text-meta text-critical">
                  {error}
                </p>
              ) : null}
              <label className="flex items-center gap-2 text-meta text-ink">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="h-4 w-4 rounded border-line text-ink accent-ink"
                />
                Remember me on this device
              </label>
              <Button type="submit" loading={busy}>
                Sign in
              </Button>
              <p className="flex items-start gap-1.5 text-micro text-ink/70">
                <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden />
                Accounts are created by the consultant. There is no public sign-up in Phase 1.
              </p>
            </form>
          )}
        </div>
      </div>

      {/* The pitch, below the form on a phone and beside it on a wide screen. */}
      <div className="order-2 flex flex-1 flex-col justify-between bg-dark px-6 py-8 text-white lg:order-1 lg:px-14 lg:py-10">
        <div className="hidden items-center gap-2 lg:flex">
          <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-white/12 text-[14px] font-bold text-white ring-1 ring-white/20">
            G
          </span>
          <span className="text-[16px] font-semibold tracking-[0.08em] text-white">GROMETRIX</span>
        </div>
        <div className="max-w-md lg:py-16">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-white lg:text-[34px]">
            Measure better.
            <br />
            Grow smarter.
          </h1>
          <p className="mt-4 text-[14px] leading-6 text-white/80">
            Business intelligence, audits and growth planning in one workspace: evidence-based findings,
            prioritised recommendations, and action plans a business can actually follow.
          </p>
          <ul className="mt-6 space-y-2.5 text-[13px] text-white/75 lg:mt-8">
            <li>Business Health Score, Data Coverage and Confidence kept separate.</li>
            <li>Every finding carries its evidence and its source.</li>
            <li>Client workspaces isolated by row level security.</li>
          </ul>
        </div>
        <p className="mt-6 text-[12px] text-white/60 lg:mt-0">Consultant-managed platform · Phase 1</p>
      </div>
    </div>
  )
}
