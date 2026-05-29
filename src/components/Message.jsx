import { useState } from 'react'
import { Copy, Check, Pencil, RefreshCw, User } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { useClipboard } from '../hooks/useClipboard.js'
import { useAutoResize } from '../hooks/useAutoResize.js'
import Markdown from './Markdown.jsx'
import { formatCost, formatTokens } from '../utils/format.js'

export default function Message({ message, isLast }) {
  const isUser = message.role === 'user'
  return isUser ? <UserMessage message={message} /> : <AssistantMessage message={message} isLast={isLast} />
}

/* ----------------------------- User ------------------------------ */

function UserMessage({ message }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(message.content)
  const editMessage = useStore((s) => s.editMessage)
  const streaming = useStore((s) => s.streaming)
  const { copied, copy } = useClipboard()
  const taRef = useAutoResize(editing ? draft : '', 320)

  const save = () => {
    const text = draft.trim()
    setEditing(false)
    if (text && text !== message.content) editMessage(message.id, text)
    else setDraft(message.content)
  }

  return (
    <div className="group mb-7 animate-fade-in">
      <div className="mb-1.5 flex items-center gap-2">
        <div className="grid h-6 w-6 place-items-center rounded-md bg-surface-3 text-content-secondary">
          <User size={14} />
        </div>
        <span className="text-xs font-medium text-content-secondary">You</span>
      </div>

      <div className="pl-8">
        {editing ? (
          <div className="rounded-xl border border-border-strong bg-surface-2 p-2">
            <textarea
              ref={taRef}
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save()
                if (e.key === 'Escape') {
                  setDraft(message.content)
                  setEditing(false)
                }
              }}
              className="w-full resize-none bg-transparent px-2 py-1 text-md leading-relaxed text-content-primary focus:outline-none"
            />
            <div className="flex justify-end gap-2 px-1 pt-1">
              <button className="btn-ghost px-3 py-1.5" onClick={() => { setDraft(message.content); setEditing(false) }}>
                Cancel
              </button>
              <button className="btn-accent px-3 py-1.5" onClick={save}>
                Save &amp; submit
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="whitespace-pre-wrap break-words text-md leading-relaxed text-content-primary">
              {message.content}
            </div>
            <div className="mt-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <ActionButton
                icon={copied ? <Check size={14} /> : <Copy size={14} />}
                label={copied ? 'Copied' : 'Copy'}
                onClick={() => copy(message.content)}
              />
              {!streaming && (
                <ActionButton icon={<Pencil size={14} />} label="Edit" onClick={() => setEditing(true)} />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/* --------------------------- Assistant --------------------------- */

function AssistantMessage({ message, isLast }) {
  const { copied, copy } = useClipboard()
  const regenerate = useStore((s) => s.regenerate)
  const streaming = useStore((s) => s.streaming)
  const models = useStore((s) => s.catalog.models)

  const modelLabel = models.find((m) => m.id === message.model)?.label || message.model || 'Assistant'
  const isStreaming = message.streaming
  const totalTokens = (message.input_tokens || 0) + (message.output_tokens || 0)

  return (
    <div className="group mb-7 animate-fade-in">
      <div className="mb-1.5 flex items-center gap-2">
        <div className="grid h-6 w-6 place-items-center rounded-md bg-accent text-[12px] font-semibold text-white">
          A
        </div>
        <span className="text-xs font-medium text-content-secondary">{modelLabel}</span>
      </div>

      <div className="pl-8">
        {message.content ? (
          <Markdown content={message.content} />
        ) : isStreaming ? (
          <div className="flex items-center gap-1.5 py-1 text-content-tertiary">
            <span className="h-2 w-2 animate-pulse rounded-full bg-content-tertiary" />
            <span className="text-sm">Thinking…</span>
          </div>
        ) : null}

        {isStreaming && message.content && (
          <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-blink bg-content-primary align-middle" />
        )}

        {message.error && (
          <div className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {message.error === 'aborted' ? 'Generation stopped.' : message.error}
          </div>
        )}

        {/* Metadata + actions */}
        {!isStreaming && (
          <div className="mt-2 flex items-center gap-3 text-[11px] text-content-tertiary">
            <div className="flex items-center gap-1">
              <ActionButton
                icon={copied ? <Check size={14} /> : <Copy size={14} />}
                label={copied ? 'Copied' : 'Copy'}
                onClick={() => copy(message.content)}
              />
              {isLast && !streaming && (
                <ActionButton icon={<RefreshCw size={14} />} label="Regenerate" onClick={regenerate} />
              )}
            </div>
            {totalTokens > 0 && (
              <div className="flex items-center gap-2.5 opacity-0 transition-opacity group-hover:opacity-100">
                <span className="h-3 w-px bg-border-strong" />
                <span title="Input / output tokens">
                  {formatTokens(message.input_tokens)} → {formatTokens(message.output_tokens)} tok
                </span>
                <span title="Estimated cost">{formatCost(message.cost)}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function ActionButton({ icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      title={label}
      className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-content-tertiary transition-colors hover:bg-surface-3 hover:text-content-primary"
    >
      {icon}
    </button>
  )
}
