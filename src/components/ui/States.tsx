import type { ReactNode } from 'react'
import { AlertTriangle, Inbox } from 'lucide-react'
import { cn } from '@/lib/cn'

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string
  description?: string
  action?: ReactNode
  icon?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-12 text-center', className)}>
      <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-canvas text-muted">
        {icon ?? <Inbox size={18} aria-hidden />}
      </div>
      <p className="text-card">{title}</p>
      {description ? <p className="max-w-md text-meta text-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-critical/30 bg-critical/5 px-4 py-3">
      <AlertTriangle size={18} className="mt-0.5 text-critical" aria-hidden />
      <div className="flex-1">
        <p className="text-meta font-medium text-ink">Something went wrong</p>
        <p className="text-meta text-muted">{message}</p>
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="text-meta font-medium text-ink underline">
          Retry
        </button>
      ) : null}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-btn bg-canvas', className)} />
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-5" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  )
}
