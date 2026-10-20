import { useEffect, useRef, useState } from 'react'
import { Shrink, Loader2 } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { formatTokens } from '../utils/format.js'
import { contextUsage, AUTO_COMPACT_AT } from '../utils/context.js'
import { Toggle } from './ui.jsx'

// Ring showing how full the model's context is; click for compaction.
export default function ContextMeter({ model, prefs }) {
  const messages = useStore((s) => s.messages)
  const running = useStore((s) => s.catalog.running)
  const streaming = useStore((s) => s.streaming)
  const compacting = useStore((s) => s.compacting)
  const autoCompact = useStore((s) => s.settings.autoCompact)
  const updateSetting = useStore((s) => s.updateSetting)
  const compact = useStore((s) => s.compact)
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const usage = contextUsage(messages, model, prefs, running)
  if (!usage) return null
  const { used, limit, pct, estimated } = usage

  const r = 7
  const c = 2 * Math.PI * r
  const color = pct > 0.9 ? 'text-red-500' : pct > 0.75 ? 'text-amber-500' : 'text-content-tertiary'

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-[0.6875rem] transition-colors hover:bg-surface-3 ${color}`}
        title={`Bağlam: ${used.toLocaleString('tr-TR')} / ${limit.toLocaleString('tr-TR')} token — sıkıştırma için tıklayın`}
      >
        {compacting ? (
          <Loader2 size={16} className="animate-spin text-accent" />
        ) : (
          <svg width="18" height="18" viewBox="0 0 18 18" className="-rotate-90">
            <circle cx="9" cy="9" r={r} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
            <circle
              cx="9"
              cy="9"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - pct)}
              strokeLinecap="round"
              className="transition-[stroke-dashoffset] duration-700 ease-out"
            />
          </svg>
        )}
        <span className="hidden tabular-nums sm:inline">
          {estimated && '~'}
          {formatTokens(used)}/{formatTokens(limit)}
        </span>
      </button>

      {open && (
        <div className="popover absolute bottom-11 right-0 z-30 w-72 origin-bottom-right overflow-hidden animate-pop-in">
          <div className="px-3.5 pb-3 pt-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-content-primary">Bağlam</span>
              <span className={`text-xs tabular-nums ${color}`}>%{Math.round(pct * 100)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${
                  pct > 0.9 ? 'bg-red-500' : pct > 0.75 ? 'bg-amber-500' : 'bg-accent'
                }`}
                style={{ width: `${Math.max(2, pct * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-[0.6875rem] leading-relaxed text-content-tertiary">
              {estimated && 'Yaklaşık · '}
              {used.toLocaleString('tr-TR')} / {limit.toLocaleString('tr-TR')} token. Dolduğunda model sohbetin başını
              unutur; sıkıştırma eski mesajları modelin kendi yazdığı bir özete çevirir. Mesajlarınız silinmez.
            </p>
          </div>
          <div className="space-y-2 border-t border-border px-3.5 py-3">
            <button
              onClick={async () => {
                setOpen(false)
                await compact()
              }}
              disabled={streaming || compacting}
              className="btn-accent w-full py-2"
            >
              <Shrink size={14} /> Sohbeti şimdi sıkıştır
            </button>
            {model?.local && (
              <Toggle
                checked={autoCompact}
                onChange={(v) => updateSetting('autoCompact', v)}
                label="Otomatik sıkıştır"
                desc={`Bağlam %${AUTO_COMPACT_AT * 100}'e ulaşınca, mesaj gönderilmeden önce.`}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
