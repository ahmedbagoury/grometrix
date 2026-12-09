import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

const base =
  'w-full rounded-btn border border-line bg-surface px-3 py-2 text-body text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/50 disabled:bg-canvas'

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string
  htmlFor?: string
  error?: string
  hint?: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-meta font-medium text-ink">
        {label}
        {required ? <span className="ml-1 text-critical">*</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="text-micro text-muted">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-micro text-critical">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cn(base, invalid && 'border-critical', className)} {...rest} />
}

export function Textarea({
  className,
  invalid,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea className={cn(base, 'min-h-24 resize-y', invalid && 'border-critical', className)} {...rest} />
}

export function Select({
  className,
  invalid,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select className={cn(base, 'pr-8', invalid && 'border-critical', className)} {...rest}>
      {children}
    </select>
  )
}
