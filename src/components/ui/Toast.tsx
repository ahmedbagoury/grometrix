import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { cn } from '@/lib/cn'

type ToastTone = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}

interface ToastApi {
  show: (message: string, tone?: ToastTone) => void
  success: (message: string) => void
  error: (message: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const remove = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const show = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = Date.now() + Math.random()
      setItems((current) => [...current, { id, tone, message }])
      window.setTimeout(() => remove(id), 5000)
    },
    [remove],
  )

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message: string) => show(message, 'success'),
      error: (message: string) => show(message, 'error'),
    }),
    [show],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-2 rounded-card border bg-surface px-4 py-3 shadow-pop',
              item.tone === 'success' && 'border-success/30',
              item.tone === 'error' && 'border-critical/30',
              item.tone === 'info' && 'border-line',
            )}
          >
            {item.tone === 'success' ? (
              <CheckCircle2 size={16} className="mt-0.5 text-success" aria-hidden />
            ) : item.tone === 'error' ? (
              <XCircle size={16} className="mt-0.5 text-critical" aria-hidden />
            ) : (
              <Info size={16} className="mt-0.5 text-info" aria-hidden />
            )}
            <p className="flex-1 text-meta text-ink">{item.message}</p>
            <button type="button" onClick={() => remove(item.id)} aria-label="Dismiss" className="text-muted hover:text-ink">
              <X size={14} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
