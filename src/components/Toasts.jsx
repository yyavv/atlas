import { X, AlertCircle, Info } from 'lucide-react'
import { useStore } from '../store/useStore.js'

export default function Toasts() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismissToast)
  if (toasts.length === 0) return null

  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="popover pointer-events-auto flex w-full items-start gap-2.5 px-3.5 py-2.5 text-sm animate-fade-in"
        >
          {t.kind === 'error' ? (
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-500 dark:text-red-400" />
          ) : (
            <Info size={16} className="mt-0.5 shrink-0 text-accent" />
          )}
          <span className="min-w-0 flex-1 text-content-primary">{t.message}</span>
          <button className="icon-btn h-5 w-5 shrink-0" onClick={() => dismiss(t.id)} title="Kapat">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  )
}
