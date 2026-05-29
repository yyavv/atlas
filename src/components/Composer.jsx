import { useState } from 'react'
import { ArrowUp, Square, Paperclip } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { useAutoResize } from '../hooks/useAutoResize.js'
import ModelSelector from './ModelSelector.jsx'

export default function Composer() {
  const [value, setValue] = useState('')
  const send = useStore((s) => s.send)
  const stop = useStore((s) => s.stop)
  const streaming = useStore((s) => s.streaming)
  const selectedModel = useStore((s) => s.selectedModel)
  const keys = useStore((s) => s.catalog.keys)
  const models = useStore((s) => s.catalog.models)
  const taRef = useAutoResize(value)

  const current = models.find((m) => m.id === selectedModel)
  const needsKey = current && !keys[current.provider]

  const submit = () => {
    const text = value.trim()
    if (!text || streaming) return
    setValue('')
    send(text)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="shrink-0 px-4 pb-4 pt-1">
      <div className="mx-auto w-full max-w-chat">
        {needsKey && (
          <div className="mb-2 text-center text-xs text-amber-400/90">
            No API key for {current.provider} — add one in Settings to start chatting.
          </div>
        )}
        <div className="rounded-2xl border border-border bg-surface-2 shadow-lg shadow-black/20 transition-colors focus-within:border-border-strong">
          <textarea
            ref={taRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Message Atlas…"
            className="block w-full resize-none bg-transparent px-4 pt-3.5 text-md leading-relaxed text-content-primary placeholder:text-content-tertiary focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                className="icon-btn h-8 w-8"
                title="Attach files (coming soon)"
                disabled
              >
                <Paperclip size={17} />
              </button>
              <ModelSelector placement="up" />
            </div>

            {streaming ? (
              <button
                onClick={stop}
                className="btn h-8 w-8 rounded-lg bg-surface-3 text-content-primary hover:bg-border-strong"
                title="Stop generating"
              >
                <Square size={14} className="fill-current" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={!value.trim()}
                className="btn h-8 w-8 rounded-lg bg-accent text-white hover:bg-accent-hover disabled:bg-surface-3 disabled:text-content-tertiary"
                title="Send"
              >
                <ArrowUp size={18} />
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-content-tertiary">
          Atlas can make mistakes. Responses are stored locally.
        </p>
      </div>
    </div>
  )
}
