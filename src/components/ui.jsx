import { useEffect } from 'react'

// Small shared UI primitives for settings-style screens.

export function Modal({ onClose, className = '', children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px] animate-fade-in-fast dark:bg-black/60"
      onMouseDown={onClose}
    >
      <div
        className={`overflow-hidden rounded-2xl border border-border bg-surface-1 shadow-2xl shadow-black/20 animate-scale-in dark:shadow-black/50 ${className}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function Section({ title, desc, children, action }) {
  return (
    <div>
      <div className="mb-2 flex items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium text-content-primary">{title}</h3>
          {desc && <p className="text-xs text-content-tertiary">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

export function Toggle({ checked, onChange, label, desc }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
      <div>
        <div className="text-sm text-content-primary">{label}</div>
        {desc && <div className="text-xs text-content-tertiary">{desc}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-accent' : 'bg-surface-3 ring-1 ring-inset ring-border-strong'
        }`}
      >
        <span
          className={`absolute left-0 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[1.125rem]' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-all duration-200 ${
            value === o.value
              ? 'bg-surface-0 text-content-primary shadow-sm'
              : 'text-content-secondary hover:text-content-primary'
          }`}
        >
          {o.icon && <o.icon size={14} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Stat({ label, value, accent }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3.5">
      <div className="text-xs text-content-tertiary">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${accent ? 'text-accent' : 'text-content-primary'}`}>{value}</div>
    </div>
  )
}
