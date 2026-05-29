import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check, Sparkles, AlertCircle } from 'lucide-react'
import { useStore } from '../store/useStore.js'

export default function ModelSelector({ placement = 'down' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const models = useStore((s) => s.catalog.models)
  const keys = useStore((s) => s.catalog.keys)
  const selectedModel = useStore((s) => s.selectedModel)
  const setModel = useStore((s) => s.setModel)
  const openSettings = useStore((s) => s.openSettings)

  const current = models.find((m) => m.id === selectedModel) || models[0]

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  // Group models by provider for the menu.
  const byProvider = models.reduce((acc, m) => {
    ;(acc[m.provider] ??= []).push(m)
    return acc
  }, {})

  const currentConfigured = current ? keys[current.provider] : false

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="btn gap-1.5 border border-border bg-surface-2 px-2.5 py-1.5 text-content-secondary hover:bg-surface-3 hover:text-content-primary"
      >
        <Sparkles size={14} className="text-accent" />
        <span className="text-sm">{current?.label || 'Select model'}</span>
        {!currentConfigured && <AlertCircle size={13} className="text-amber-400" />}
        <ChevronDown size={14} className="text-content-tertiary" />
      </button>

      {open && (
        <div
          className={`absolute left-0 z-30 w-64 overflow-hidden rounded-xl border border-border bg-surface-2 py-1.5 shadow-2xl shadow-black/50 animate-fade-in ${
            placement === 'up' ? 'bottom-11' : 'top-10 left-auto right-0'
          }`}
        >
          {Object.entries(byProvider).map(([provider, list]) => (
            <div key={provider} className="px-1">
              <div className="flex items-center justify-between px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-content-tertiary">
                <span>{provider}</span>
                {!keys[provider] && (
                  <button
                    onClick={() => {
                      setOpen(false)
                      openSettings()
                    }}
                    className="text-amber-400 hover:underline"
                  >
                    Add key
                  </button>
                )}
              </div>
              {list.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    setModel(m.id)
                    setOpen(false)
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm text-content-secondary transition-colors hover:bg-surface-3 hover:text-content-primary"
                >
                  <div className="min-w-0">
                    <div className="truncate text-content-primary">{m.label}</div>
                    <div className="text-[11px] text-content-tertiary">
                      ${m.pricing.input}/${m.pricing.output} per 1M
                    </div>
                  </div>
                  {m.id === selectedModel && <Check size={15} className="shrink-0 text-accent" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
