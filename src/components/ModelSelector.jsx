import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check, AlertCircle, HardDrive, Cloud, Search, RefreshCw, Download } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { formatBytes } from '../utils/format.js'
import CapabilityBadges from './CapabilityBadges.jsx'

export default function ModelSelector() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef(null)
  const models = useStore((s) => s.catalog.models)
  const keys = useStore((s) => s.catalog.keys)
  const providers = useStore((s) => s.catalog.providers)
  const running = useStore((s) => s.catalog.running)
  const ollama = useStore((s) => s.catalog.ollama)
  const loading = useStore((s) => s.catalogLoading)
  const selectedModel = useStore((s) => s.selectedModel)
  const current = useStore((s) => s.currentModel())
  const setModel = useStore((s) => s.setModel)
  const openSettings = useStore((s) => s.openSettings)
  const refreshCatalog = useStore((s) => s.refreshCatalog)

  useEffect(() => {
    if (!open) return
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const q = query.trim().toLowerCase()
  const filtered = models.filter((m) => !q || `${m.label} ${m.id} ${m.details?.family || ''}`.toLowerCase().includes(q))
  const local = filtered.filter((m) => m.local)
  const cloud = filtered.filter((m) => !m.local)
  const runningNames = new Set(running.map((r) => r.name))
  const providerLabel = (id) => providers.find((p) => p.id === id)?.label || id

  const choose = (m) => {
    setModel(m.key)
    setOpen(false)
    setQuery('')
  }

  const Icon = current?.local ? HardDrive : Cloud

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="btn min-w-0 max-w-[14rem] gap-1.5 border border-border bg-surface-2 px-2.5 py-1.5 text-content-secondary hover:bg-surface-3 hover:text-content-primary"
        title={current ? `${current.label} — model değiştir` : 'Model seç'}
      >
        <Icon size={14} className="shrink-0 text-accent" />
        <span className="truncate text-sm">{current?.label || 'Model seç'}</span>
        {current && !keys[current.provider] && <AlertCircle size={13} className="shrink-0 text-amber-500" />}
        <ChevronDown size={14} className="shrink-0 text-content-tertiary" />
      </button>

      {open && (
        <div className="popover absolute bottom-11 left-0 z-30 flex max-h-[min(32rem,70vh)] w-[22rem] flex-col overflow-hidden origin-bottom-left animate-pop-in">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search size={14} className="shrink-0 text-content-tertiary" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false)
                if (e.key === 'Enter' && filtered[0]) choose(filtered[0])
              }}
              placeholder="Model ara…"
              className="w-full bg-transparent py-2.5 text-sm text-content-primary placeholder:text-content-tertiary focus:outline-none"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-1">
            <GroupHeader icon={HardDrive} label="Yerel · Ollama">
              {!ollama?.online && <span className="normal-case text-red-500">çevrimdışı</span>}
            </GroupHeader>
            {local.length === 0 && (
              <p className="px-2.5 py-2 text-xs text-content-tertiary">
                {!ollama?.online
                  ? 'Ollama çalışmıyor. `ollama serve` ile başlatın.'
                  : q
                    ? 'Eşleşen yerel model yok.'
                    : 'Yüklü model yok.'}
              </p>
            )}
            {local.map((m) => (
              <ModelRow
                key={m.key}
                model={m}
                selected={m.key === selectedModel}
                running={runningNames.has(m.id)}
                onClick={() => choose(m)}
                subtitle={[m.details?.parameterSize, m.details?.quantization, m.details?.size ? formatBytes(m.details.size) : null]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}

            {cloud.length > 0 && (
              <>
                <GroupHeader icon={Cloud} label="Bulut" />
                {cloud.map((m) => (
                  <ModelRow
                    key={m.key}
                    model={m}
                    selected={m.key === selectedModel}
                    onClick={() => choose(m)}
                    subtitle={
                      <>
                        {providerLabel(m.provider)} · ${m.pricing.input}/${m.pricing.output} / 1M
                        {!keys[m.provider] && (
                          <span className="ml-1 text-amber-600 dark:text-amber-400">· anahtar yok</span>
                        )}
                      </>
                    }
                  />
                ))}
              </>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-2 py-1.5">
            <button className="btn-ghost px-2 py-1 text-xs" onClick={refreshCatalog} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Yenile
            </button>
            <button
              className="btn-ghost px-2 py-1 text-xs"
              onClick={() => {
                setOpen(false)
                openSettings('ollama')
              }}
            >
              <Download size={13} /> Model indir / yönet
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function GroupHeader({ icon: Icon, label, children }) {
  return (
    <div className="flex items-center justify-between px-2.5 pb-1 pt-2 text-[0.6875rem] font-medium uppercase tracking-wide text-content-tertiary">
      <span className="flex items-center gap-1.5">
        <Icon size={12} /> {label}
      </span>
      {children}
    </div>
  )
}

function ModelRow({ model, selected, running, onClick, subtitle }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-surface-3 ${
        selected ? 'bg-surface-3/60' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {running && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" title="Bellekte yüklü" />}
          <span className="truncate text-sm text-content-primary" title={model.id}>
            {model.label}
          </span>
          {model.id.includes('/') && (
            <span className="truncate text-[0.6875rem] text-content-tertiary">{model.id.split('/').slice(0, -1).join('/')}</span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          {subtitle && <span className="truncate text-[0.6875rem] text-content-tertiary">{subtitle}</span>}
          <CapabilityBadges capabilities={model.capabilities} compact />
        </div>
      </div>
      {selected && <Check size={15} className="shrink-0 text-accent" />}
    </button>
  )
}
