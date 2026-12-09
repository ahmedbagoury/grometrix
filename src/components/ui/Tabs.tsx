import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface TabItem {
  key: string
  label: string
  count?: number
}

export function Tabs({
  items,
  active,
  onChange,
  className,
}: {
  items: TabItem[]
  active: string
  onChange: (key: string) => void
  className?: string
}) {
  return (
    <div role="tablist" className={cn('flex gap-1 overflow-x-auto border-b border-line', className)}>
      {items.map((item) => {
        const selected = item.key === active
        return (
          <button
            key={item.key}
            role="tab"
            aria-selected={selected}
            type="button"
            onClick={() => onChange(item.key)}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-meta font-medium transition-colors',
              selected ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {item.label}
            {typeof item.count === 'number' ? (
              <span className="ml-1.5 rounded-full bg-canvas px-1.5 py-0.5 text-micro text-muted">{item.count}</span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ children }: { children: ReactNode }) {
  return <div className="pt-4">{children}</div>
}
