import { useState } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'

// Numbered document excerpts an answer was based on ([1], [2] … in the text).
export default function Sources({ sources }) {
  const [open, setOpen] = useState(null)
  if (!sources?.length) return null

  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wide text-content-tertiary">
        <BookOpen size={12} /> Kaynaklar
      </div>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((s, i) => (
          <button
            key={i}
            onClick={() => setOpen(open === i ? null : i)}
            title={s.text.slice(0, 300)}
            className={`flex max-w-[16rem] items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors animate-pop-in ${
              open === i
                ? 'border-accent/50 bg-accent/10 text-content-primary'
                : 'border-border bg-surface-1 text-content-secondary hover:border-border-strong hover:text-content-primary'
            }`}
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <span className="grid h-4 min-w-[1rem] place-items-center rounded bg-accent/20 px-1 text-[0.625rem] font-semibold text-accent">
              {i + 1}
            </span>
            <span className="truncate">{s.name}</span>
            {s.page && <span className="shrink-0 text-content-tertiary">s. {s.page}</span>}
            <ChevronDown size={12} className={`shrink-0 transition-transform ${open === i ? 'rotate-180' : ''}`} />
          </button>
        ))}
      </div>
      {open !== null && sources[open] && (
        <blockquote className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border-l-2 border-accent/60 bg-surface-1 px-3 py-2 text-xs leading-relaxed text-content-secondary animate-fade-in">
          {sources[open].text}
        </blockquote>
      )}
    </div>
  )
}
