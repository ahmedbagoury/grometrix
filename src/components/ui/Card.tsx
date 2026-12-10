import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Card({
  children,
  className,
  as: Tag = 'section',
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}) {
  return (
    <Tag className={cn('rounded-card border border-line bg-surface shadow-card', className)}>{children}</Tag>
  )
}

export function CardHeader({
  title,
  description,
  action,
  className,
  titleClassName,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  /** The report sets its own scale; other surfaces keep the default. */
  titleClassName?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 print:break-after-avoid print:break-inside-avoid', className)}>
      <div>
        <h3 className={titleClassName ?? 'text-card'}>{title}</h3>
        {description ? <p className="mt-0.5 text-meta text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('px-5 py-4', className)}>{children}</div>
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string
  description?: string
  actions?: ReactNode
  breadcrumb?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {breadcrumb ? <div className="mb-1 text-micro text-muted">{breadcrumb}</div> : null}
        <h1 className="text-page">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-body text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
