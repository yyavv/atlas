import { useEffect, useRef, useState } from 'react'
import { MemoryStick, PowerOff, Loader2 } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { formatBytes } from '../utils/format.js'

const POLL_MS = 15000

// "Unloads in 4 min" from Ollama's expires_at; keep_alive=-1 shows as pinned.
function expiryLabel(expiresAt, now) {
  const t = Date.parse(expiresAt)
  if (!t) return null
  const ms = t - now
  if (ms > 30 * 24 * 3600 * 1000) return 'sürekli bellekte'
  if (ms <= 0) return 'boşaltılıyor…'
  const min = Math.round(ms / 60000)
  return min < 1 ? '1 dk içinde boşalır' : `${min} dk sonra boşalır`
}

const shortName = (name) => name.split('/').pop().replace(/:latest$/, '')

// Composer chip showing which local models sit in RAM, with one-click unload.
export default function MemoryIndicator({ model }) {
  const running = useStore((s) => s.catalog.running)
  const streaming = useStore((s) => s.streaming)
  const refreshRunning = useStore((s) => s.refreshRunning)
  const unloadModels = useStore((s) => s.unloadModels)
  const openSettings = useStore((s) => s.openSettings)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null) // model name or 'all'
  const ref = useRef(null)

  // Models also unload on their own (keep_alive), so poll while visible.
  useEffect(() => {
    const tick = () => document.visibilityState === 'visible' && refreshRunning()
    const t = setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [refreshRunning])

  useEffect(() => {
    if (!open) return
    refreshRunning()
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open, refreshRunning])

  if (!running?.length) return null

  const current = model?.local ? running.find((r) => r.name === model.id) : null
  const total = running.reduce((n, r) => n + (r.sizeVram || r.size || 0), 0)
  const now = Date.now()

  const unload = async (names, key) => {
    setBusy(key)
    await unloadModels(names)
    setBusy(null)
    if (names.length === running.length) setOpen(false)
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Bellekteki modeller — boşaltmak için tıklayın"
        className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[0.6875rem] text-content-tertiary transition-colors hover:bg-surface-3 hover:text-content-primary animate-fade-in"
      >
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-40" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
        </span>
        <MemoryStick size={14} />
        <span className="hidden tabular-nums sm:inline">
          {current ? formatBytes(current.sizeVram || current.size) : `${running.length} model`}
        </span>
      </button>

      {open && (
        <div className="popover absolute bottom-11 right-0 z-30 w-72 origin-bottom-right overflow-hidden animate-pop-in">
          <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
            <span className="text-sm font-medium text-content-primary">Bellekteki modeller</span>
            <span className="text-[0.6875rem] tabular-nums text-content-tertiary">{formatBytes(total)}</span>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {running.map((r) => {
              const isCurrent = r.name === model?.id
              const locked = isCurrent && streaming
              return (
                <div key={r.name} className="flex items-center gap-2.5 px-3.5 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm text-content-primary" title={r.name}>
                        {shortName(r.name)}
                      </span>
                      {isCurrent && <span className="badge bg-accent/15 text-accent">bu sohbet</span>}
                    </div>
                    <div className="text-[0.6875rem] text-content-tertiary">
                      {formatBytes(r.sizeVram || r.size)}
                      {expiryLabel(r.expiresAt, now) && ` · ${expiryLabel(r.expiresAt, now)}`}
                    </div>
                  </div>
                  <button
                    onClick={() => unload([r.name], r.name)}
                    disabled={Boolean(busy) || locked}
                    title={locked ? 'Yanıt üretilirken boşaltılamaz' : 'Bellekten boşalt'}
                    className="btn shrink-0 gap-1 px-2 py-1 text-xs text-content-secondary hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
                  >
                    {busy === r.name ? <Loader2 size={13} className="animate-spin" /> : <PowerOff size={13} />}
                    Boşalt
                  </button>
                </div>
              )
            })}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border px-3.5 py-2">
            <button
              className="text-[0.6875rem] text-content-tertiary underline-offset-2 hover:text-content-primary hover:underline"
              onClick={() => {
                setOpen(false)
                openSettings('general')
              }}
            >
              Otomatik boşaltma süresi…
            </button>
            {running.length > 1 && (
              <button
                onClick={() => unload(running.map((r) => r.name), 'all')}
                disabled={Boolean(busy) || streaming}
                className="btn gap-1 px-2 py-1 text-xs text-red-600 hover:bg-red-500/15 dark:text-red-400"
              >
                {busy === 'all' ? <Loader2 size={13} className="animate-spin" /> : <PowerOff size={13} />}
                Tümünü boşalt
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
