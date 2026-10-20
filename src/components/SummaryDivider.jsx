import { useState } from 'react'
import { Shrink, ChevronDown, Undo2 } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { formatTokens } from '../utils/format.js'
import Markdown from './Markdown.jsx'

// Marks where a chat was compacted: above it the model only sees the summary.
export default function SummaryDivider({ message }) {
  const [open, setOpen] = useState(false)
  const uncompact = useStore((s) => s.uncompact)
  const streaming = useStore((s) => s.streaming)
  const { beforeTokens, afterTokens, summarized } = message.stats || {}

  return (
    <div className="my-8 animate-rise-in">
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent to-border-strong" />
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-content-tertiary">
          <span className="flex items-center gap-1.5 font-medium text-content-secondary">
            <Shrink size={13} className="text-accent" /> Sohbet özetlendi
          </span>
          {beforeTokens > 0 && (
            <span className="tabular-nums" title={`${summarized} mesaj özetlendi`}>
              {formatTokens(beforeTokens)} → ~{formatTokens(afterTokens)} token
            </span>
          )}
          <button
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-surface-3 hover:text-content-primary"
          >
            Özeti {open ? 'gizle' : 'gör'}
            <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          <button
            onClick={() => uncompact(message.id)}
            disabled={streaming}
            title="Özeti kaldır; model yine tüm geçmişi görsün"
            className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-surface-3 hover:text-content-primary disabled:opacity-40"
          >
            <Undo2 size={12} /> Geri al
          </button>
        </div>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent to-border-strong" />
      </div>
      <p className="mt-1.5 text-center text-[0.6875rem] text-content-tertiary">
        Model bu çizginin üstünü yalnızca özet olarak hatırlıyor.
      </p>
      {open && (
        <div className="mx-auto mt-3 max-w-[90%] rounded-xl border border-border bg-surface-1 px-4 py-3 animate-fade-in">
          <Markdown content={message.content} className="prose-chat prose-thinking" />
        </div>
      )}
    </div>
  )
}
