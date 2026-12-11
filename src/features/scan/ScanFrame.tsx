import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'

/**
 * The frame around the scan surface and the report.
 *
 * Both used to render with no horizontal padding at all, so at 390 the heading
 * and the body copy ran into the screen edge. Every route that shows a scan now
 * comes through here: one gutter, one bar, and the three places he works always
 * one tap apart - read a site, his history, the workspace.
 */
export function ScanFrame({
  children,
  current,
  /** True when the child brings its own gutters (the report template does). */
  bleed = false,
}: {
  children: ReactNode
  current: 'scan' | 'workspace' | 'report'
  bleed?: boolean
}) {
  const tab = (active: boolean) =>
    cn(
      'rounded-btn px-3 py-1.5 text-meta font-medium transition-colors',
      active ? 'bg-ink text-white' : 'text-muted hover:bg-canvas hover:text-ink',
    )

  return (
    <div className="min-h-screen bg-canvas">
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/scan" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-accent text-[13px] font-bold text-ink">
              G
            </span>
            <span className="text-[15px] font-semibold tracking-[0.08em] text-ink">GROMETRIX</span>
          </Link>
          <nav className="flex items-center gap-1" aria-label="Scan navigation">
            <Link to="/scan" className={tab(current === 'scan')}>
              Read a site
            </Link>
            <Link to="/scan#history" className={tab(false)}>
              History
            </Link>
            <Link to="/admin" className={tab(current === 'workspace')}>
              Workspace
            </Link>
          </nav>
        </div>
      </div>
      <div className={cn('mx-auto max-w-[1320px]', bleed ? '' : 'px-4 sm:px-6')}>{children}</div>
    </div>
  )
}
