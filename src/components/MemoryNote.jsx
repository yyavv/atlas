import { useState } from 'react'
import { Brain, ChevronDown, Undo2 } from 'lucide-react'
import { useStore } from '../store/useStore.js'

// "Belleğe eklendi" note under an answer whose exchange changed the memory.
export default function MemoryNote({ messageId, memory }) {
  const undoMemory = useStore((s) => s.undoMemory)
  const openSettings = useStore((s) => s.openSettings)
  const [open, setOpen] = useState(false)

  const { added = [], updated = [], forgotten = [], full, undone } = memory
  const items = [
    ...added.map((m) => ({ ...m, kind: 'add' })),
    ...updated.map((m) => ({ ...m, kind: 'update' })),
    ...forgotten.map((m) => ({ ...m, kind: 'forget' })),
  ]
  const label = undone
    ? 'Bellek değişikliği geri alındı'
    : !items.length && full
      ? 'Bellek dolu — yeni bilgi kaydedilemedi'
      : forgotten.length && !added.length && !updated.length
        ? 'Bellekten silindi'
        : updated.length && !added.length
          ? 'Bellek güncellendi'
          : 'Belleğe kaydedildi'
  const first = items[0]

  return (
    <div className={`mt-3 text-xs animate-fade-in ${undone ? 'opacity-60' : ''}`}>
      <div className="inline-flex max-w-full items-center gap-1 rounded-lg border border-border bg-surface-1 py-0.5 pl-2 pr-1 text-content-secondary">
        <Brain size={13} className="shrink-0 text-accent" />
        <button
          className="flex min-w-0 items-center gap-1 hover:text-content-primary"
          onClick={() => setOpen((v) => !v)}
          title="Ayrıntılar"
        >
          <span className="shrink-0 font-medium">{label}</span>
          {first && !undone && (
            <span className="truncate text-content-tertiary">
              · {first.content}
              {items.length > 1 ? ` (+${items.length - 1})` : ''}
            </span>
          )}
          {items.length > 0 && (
            <ChevronDown size={12} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
          )}
        </button>
        {!undone && items.length > 0 && (
          <button
            className="icon-btn ml-1 h-5 w-5 shrink-0"
            title="Geri al"
            onClick={() => undoMemory(messageId)}
          >
            <Undo2 size={12} />
          </button>
        )}
      </div>

      {open && (
        <div className="mt-1.5 space-y-1 rounded-lg border border-border bg-surface-1 px-3 py-2 animate-fade-in">
          {items.map((m) => (
            <div key={`${m.kind}-${m.id}`} className="flex gap-2 text-content-secondary">
              <span
                className={`shrink-0 font-semibold ${
                  m.kind === 'add' ? 'text-emerald-600 dark:text-emerald-400' : m.kind === 'forget' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {m.kind === 'add' ? '+' : m.kind === 'forget' ? '−' : '~'}
              </span>
              <span className={m.kind === 'forget' ? 'line-through' : ''}>
                {m.content}
                {m.kind === 'update' && m.previous && (
                  <span className="block text-content-tertiary line-through">{m.previous}</span>
                )}
              </span>
            </div>
          ))}
          <button
            className="pt-1 text-content-tertiary underline-offset-2 hover:text-content-primary hover:underline"
            onClick={() => openSettings('memory')}
          >
            Belleği yönet
          </button>
        </div>
      )}
    </div>
  )
}
