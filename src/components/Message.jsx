import { useState } from 'react'
import {
  Copy,
  Check,
  Pencil,
  RefreshCw,
  Trash2,
  Gauge,
  Clock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { useClipboard } from '../hooks/useClipboard.js'
import { useAutoResize } from '../hooks/useAutoResize.js'
import Markdown from './Markdown.jsx'
import ThinkingBlock from './ThinkingBlock.jsx'
import Attachments from './Attachments.jsx'
import Sources from './Sources.jsx'
import { FilesContext } from './FileCard.jsx'
import ExportMenu from './ExportMenu.jsx'
import MemoryNote from './MemoryNote.jsx'
import SummaryDivider from './SummaryDivider.jsx'
import Logo from './Logo.jsx'
import { formatCost, formatTokens, formatDuration } from '../utils/format.js'
import { findModel, keyOf } from '../utils/models.js'

export default function Message({ message, isLast }) {
  if (message.kind === 'summary') return <SummaryDivider message={message} />
  const isUser = message.role === 'user'
  return isUser ? <UserMessage message={message} /> : <AssistantMessage message={message} isLast={isLast} />
}

/* ----------------------------- User ------------------------------ */

function UserMessage({ message }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(message.content)
  const editMessage = useStore((s) => s.editMessage)
  const deleteMessage = useStore((s) => s.deleteMessage)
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
    <div className="group mb-7 flex flex-col items-end animate-slide-in-right">
      {message.attachments?.length > 0 && (
        <div className="mb-2 max-w-[85%]">
          <Attachments items={message.attachments} align="end" />
        </div>
      )}

      {editing ? (
        <div className="w-full rounded-2xl border border-border-strong bg-surface-2 p-2">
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
            className="chat-text w-full resize-none bg-transparent px-2 py-1 text-content-primary focus:outline-none"
          />
          <div className="flex items-center justify-end gap-2 px-1 pt-1">
            <span className="mr-auto text-[0.6875rem] text-content-tertiary">
              Yeni bir dal açılır; önceki sürüme ‹ › ile dönebilirsiniz
            </span>
            <button
              className="btn-ghost px-3 py-1.5"
              onClick={() => {
                setDraft(message.content)
                setEditing(false)
              }}
            >
              Vazgeç
            </button>
            <button className="btn-accent px-3 py-1.5" onClick={save}>
              Kaydet ve gönder
            </button>
          </div>
        </div>
      ) : (
        <>
          {message.content && (
            <div className="max-w-[85%] whitespace-pre-wrap break-words chat-text rounded-2xl rounded-br-md bg-surface-3 px-4 py-2.5 text-content-primary">
              {message.content}
            </div>
          )}
          <div className="mt-1 flex items-center gap-0.5">
            <div className="flex translate-y-1 items-center gap-0.5 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
              <ActionButton
                icon={copied ? <Check size={14} className="animate-pop text-emerald-500" /> : <Copy size={14} />}
                label={copied ? 'Kopyalandı' : 'Kopyala'}
                onClick={() => copy(message.content)}
              />
              {!streaming && (
                <>
                  <ActionButton
                    icon={<Pencil size={14} />}
                    label="Düzenle"
                    onClick={() => {
                      setDraft(message.content)
                      setEditing(true)
                    }}
                  />
                  <ActionButton
                    icon={<Trash2 size={14} />}
                    label="Sil (bu mesaj ve altındaki yanıtlar)"
                    onClick={() => deleteMessage(message.id)}
                  />
                </>
              )}
            </div>
            <BranchNav message={message} />
          </div>
        </>
      )}
    </div>
  )
}

/* --------------------------- Assistant --------------------------- */

function AssistantMessage({ message, isLast }) {
  const { copied, copy } = useClipboard()
  const regenerate = useStore((s) => s.regenerate)
  const deleteMessage = useStore((s) => s.deleteMessage)
  const streaming = useStore((s) => s.streaming)
  const models = useStore((s) => s.catalog.models)
  const showStats = useStore((s) => s.settings.showStats)

  const model = findModel(models, keyOf(message.provider, message.model))
  const modelLabel = model?.label || message.model?.split('/').pop().replace(/:latest$/, '') || 'Asistan'
  const isStreaming = message.streaming
  const hasThinking = Boolean(message.thinking)

  return (
    <div className="group mb-7 animate-rise-in">
      <div className="mb-2 flex items-center gap-[8px]">
        <Logo size={22} className={isStreaming ? 'animate-pulse' : ''} />
        <span className="text-xs font-medium text-content-secondary">{modelLabel}</span>
      </div>

      <div className="pl-[30px]">
        {hasThinking && <ThinkingBlock message={message} />}

        {message.content ? (
          <FilesContext.Provider value={{ files: message.files, streaming: isStreaming }}>
            <Markdown content={message.content} />
          </FilesContext.Provider>
        ) : isStreaming && !hasThinking ? (
          <div className="flex items-center gap-2.5 py-1.5 text-content-tertiary">
            <span className="typing-dots">
              <span />
              <span />
              <span />
            </span>
            <span className="shimmer-text text-sm">
              {message.provider === 'ollama' ? 'Model hazırlanıyor…' : 'Yanıt bekleniyor…'}
            </span>
          </div>
        ) : null}

        {message.sources?.length > 0 && (message.content || !isStreaming) && <Sources sources={message.sources} />}

        {isStreaming && message.content && (
          <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-blink bg-content-primary align-middle" />
        )}

        {message.error &&
          (message.error === 'aborted' ? (
            <div className="mt-2 text-xs text-content-tertiary">Üretim durduruldu.</div>
          ) : (
            <div className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div>{message.error}</div>
                  {message.errorDetail && (
                    <div className="mt-1 break-words font-mono text-[0.6875rem] opacity-70">{message.errorDetail}</div>
                  )}
                </div>
              </div>
              {isLast && !streaming && (
                <button className="btn-ghost mt-2 px-2.5 py-1 text-xs" onClick={() => regenerate(message.id)}>
                  <RefreshCw size={12} /> Tekrar dene
                </button>
              )}
            </div>
          ))}

        {message.stats?.memory && !isStreaming && <MemoryNote messageId={message.id} memory={message.stats.memory} />}

        {/* Metadata + actions */}
        {!isStreaming && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-content-tertiary">
            <div className="flex items-center gap-0.5">
              <BranchNav message={message} />
              {message.content && (
                <ActionButton
                  icon={copied ? <Check size={14} className="animate-pop text-emerald-500" /> : <Copy size={14} />}
                  label={copied ? 'Kopyalandı' : 'Kopyala'}
                  onClick={() => copy(message.content)}
                />
              )}
              {!streaming && (
                <ActionButton
                  icon={<RefreshCw size={14} />}
                  label={isLast ? 'Yeniden üret' : 'Buradan yeniden üret (yeni dal)'}
                  onClick={() => regenerate(message.id)}
                />
              )}
              {message.content && !streaming && <ExportMenu messageId={message.id} />}
              {!streaming && (
                <ActionButton icon={<Trash2 size={14} />} label="Sil" onClick={() => deleteMessage(message.id)} />
              )}
            </div>
            {showStats && <Stats message={message} />}
          </div>
        )}
      </div>
    </div>
  )
}

function Stats({ message }) {
  const { stats } = message
  const tokens = (message.input_tokens || 0) + (message.output_tokens || 0)
  if (!tokens && !stats) return null

  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
      <span className="h-3 w-px bg-border-strong" />
      {stats?.tokensPerSec ? (
        <span className="flex items-center gap-1" title="Üretim hızı">
          <Gauge size={12} /> {stats.tokensPerSec} tok/sn
        </span>
      ) : null}
      {tokens > 0 && (
        <span
          title={`Girdi: ${message.input_tokens} token${
            stats?.cachedTokens ? ` (${stats.cachedTokens} önbellekten)` : ''
          } · Çıktı: ${message.output_tokens} token`}
        >
          {formatTokens(message.input_tokens)} → {formatTokens(message.output_tokens)} token
        </span>
      )}
      {stats?.totalMs ? (
        <span
          className="flex items-center gap-1"
          title={
            stats.loadMs > 300
              ? `Model yükleme: ${formatDuration(stats.loadMs)} · İstem işleme: ${formatDuration(stats.promptEvalMs)}`
              : `İstem işleme: ${formatDuration(stats.promptEvalMs || 0)}`
          }
        >
          <Clock size={12} /> {formatDuration(stats.totalMs)}
        </span>
      ) : null}
      {stats?.doneReason === 'length' && (
        <span className="text-amber-600 dark:text-amber-400" title="Maksimum yanıt uzunluğuna ulaşıldı">
          kesildi (uzunluk)
        </span>
      )}
      {message.cost > 0 && <span title="Tahmini maliyet">{formatCost(message.cost)}</span>}
    </div>
  )
}

// ‹ 2/3 › — switch between versions of this message (edits / regenerations).
function BranchNav({ message }) {
  const switchBranch = useStore((s) => s.switchBranch)
  const streaming = useStore((s) => s.streaming)
  const branch = message.branch
  if (!branch || branch.siblings.length < 2) return null
  const { index, siblings } = branch
  const go = (i) => !streaming && switchBranch(siblings[i])

  return (
    <div className="flex items-center text-[0.6875rem] tabular-nums text-content-tertiary animate-fade-in">
      <button
        className="icon-btn h-6 w-6"
        disabled={index === 0 || streaming}
        onClick={() => go(index - 1)}
        title="Önceki sürüm"
      >
        <ChevronLeft size={14} />
      </button>
      <span className="min-w-[2.25rem] text-center">
        {index + 1} / {siblings.length}
      </span>
      <button
        className="icon-btn h-6 w-6"
        disabled={index === siblings.length - 1 || streaming}
        onClick={() => go(index + 1)}
        title="Sonraki sürüm"
      >
        <ChevronRight size={14} />
      </button>
    </div>
  )
}

function ActionButton({ icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      title={label}
      className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.6875rem] text-content-tertiary transition-colors hover:bg-surface-3 hover:text-content-primary"
    >
      {icon}
    </button>
  )
}
