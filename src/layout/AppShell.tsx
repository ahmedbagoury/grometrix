import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { LogOut, Menu, ShieldOff, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useSession } from '@/app/session'
import { initials } from '@/domain/format'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
}

export function AppShell({
  nav,
  title,
  children,
}: {
  nav: NavItem[]
  title: string
  children: ReactNode
}) {
  const { user, signOut, signOutEverywhere, config } = useSession()
  const [open, setOpen] = useState(false)
  const location = useLocation()

  return (
    <div className="min-h-screen bg-canvas">
      <div
        className={cn(
          'fixed inset-0 z-30 bg-ink/40 lg:hidden',
          open ? 'block' : 'hidden',
        )}
        onClick={() => setOpen(false)}
        aria-hidden
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-sidebar flex-col bg-dark text-white transition-transform lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2" onClick={() => setOpen(false)}>
            <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-accent text-[13px] font-bold text-ink">
              G
            </span>
            <span className="text-[15px] font-semibold tracking-[0.08em]">GROMETRIX</span>
          </Link>
          <button
            type="button"
            className="text-white/60 hover:text-white lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
        <p className="px-5 pb-4 text-[11px] uppercase tracking-[0.14em] text-white/40">{title}</p>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin' || item.to === '/workspace'}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-btn px-3 py-2 text-[13.5px] transition-colors',
                  isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white',
                )
              }
            >
              <span className={cn('text-white/50', location.pathname === item.to && 'text-accent')}>{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-3 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[12px] font-semibold">
              {initials(user?.fullName ?? 'User')}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-white">{user?.fullName}</p>
              <p className="truncate text-[11px] text-white/50">{user?.role === 'admin' ? 'Consultant' : 'Client'}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              className="rounded-btn p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <LogOut size={16} />
            </button>
            <button
              type="button"
              onClick={() => void signOutEverywhere()}
              aria-label="Sign out on every device"
              title="Sign out on every device"
              className="rounded-btn p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <ShieldOff size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-sidebar">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-canvas/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            className="rounded-btn p-1.5 text-muted hover:bg-surface lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>
          <div className="flex flex-1 items-center justify-between gap-3">
            <span className="text-meta text-muted">Measure Better. Grow Smarter.</span>
            {config.mode === 'demo' ? (
              <span className="rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-micro font-medium text-warning">
                Demo mode · local data
              </span>
            ) : (
              <span className="rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-micro font-medium text-success">
                Connected to Supabase
              </span>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-shell px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}
