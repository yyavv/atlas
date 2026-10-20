import { useEffect, useState } from 'react'
import { ChevronRight, Lightbulb } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import Markdown from './Markdown.jsx'
import { formatDuration } from '../utils/format.js'

// Collapsible reasoning trace. Opens by itself while the model is thinking,
// folds away once the answer starts (unless the user opened it, or prefers it open).
export default function ThinkingBlock({ message }) {
  const expandThinking = useStore((s) => s.settings.expandThinking)
  const [userOpen, setUserOpen] = useState(null)
  const isThinking = message.streaming && !message.content
  const open = userOpen ?? (isThinking || expandThinking)

  const now = useTicker(isThinking)
  const durationMs =
    message.stats?.thinkingMs ||
    (message.thinkingStartedAt
      ? (message.thinkingEndedAt || (message.streaming ? now : message.thinkingStartedAt)) -
        message.thinkingStartedAt
      : 0)

  const label = isThinking
    ? `Düşünüyor${durationMs > 1000 ? ` · ${Math.floor(durationMs / 1000)} sn` : '…'}`
    : durationMs
      ? `${formatDuration(durationMs)} düşündü`
      : 'Düşünce süreci'

  return (
    <div className="mb-3">
      <button
        onClick={() => setUserOpen(!open)}
        className="group/think flex items-center gap-1.5 rounded-md py-1 text-sm text-content-tertiary transition-colors hover:text-content-primary"
      >
        <Lightbulb
          size={14}
          className={isThinking ? 'animate-glow text-amber-500 dark:text-amber-400' : ''}
          fill={isThinking ? 'currentColor' : 'none'}
          fillOpacity={0.3}
        />
        <span className={isThinking ? 'shimmer-text font-medium' : ''}>{label}</span>
        <ChevronRight size={14} className={`transition-transform duration-200 ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="mt-1.5 max-h-[28rem] overflow-y-auto border-l-2 border-border-strong pl-4 animate-fade-in-fast">
          <Markdown content={message.thinking} className="prose-chat prose-thinking" />
        </div>
      )}
    </div>
  )
}

function useTicker(active) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [active])
  return now
}
