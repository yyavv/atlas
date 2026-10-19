import { useRef, useState } from 'react'
import { ArrowUp, Square, Paperclip, Lightbulb, LightbulbOff } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { useAutoResize } from '../hooks/useAutoResize.js'
import { ALT } from '../hooks/useShortcuts.js'
import { supports, effectiveThink, THINK_LEVEL_LABELS } from '../utils/models.js'
import { formatTokens } from '../utils/format.js'
import ModelSelector from './ModelSelector.jsx'
import ModelParams from './ModelParams.jsx'
import CollectionPicker from './CollectionPicker.jsx'
import MemoryIndicator from './MemoryIndicator.jsx'
import Attachments from './Attachments.jsx'

const EMPTY = {}

export default function Composer() {
  const [value, setValue] = useState('')
  const send = useStore((s) => s.send)
  const stop = useStore((s) => s.stop)
  const streaming = useStore((s) => s.streaming)
  const keys = useStore((s) => s.catalog.keys)
  const model = useStore((s) => s.currentModel())
  const prefs = useStore((s) => s.modelPrefs[s.selectedModel]) || EMPTY
  const sendOnEnter = useStore((s) => s.settings.sendOnEnter)
  const attachments = useStore((s) => s.draftAttachments)
  const addFiles = useStore((s) => s.addFiles)
  const removeAttachment = useStore((s) => s.removeAttachment)
  const openSettings = useStore((s) => s.openSettings)
  const taRef = useAutoResize(value)
  const fileRef = useRef(null)

  const needsKey = model && !keys[model.provider]
  const canSend = (value.trim() || attachments.length > 0) && !streaming

  const submit = async () => {
    if (!canSend) return
    const text = value
    setValue('')
    const ok = await send(text)
    if (!ok) setValue(text) // keep the draft if sending was refused
  }

  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    const modifier = e.metaKey || e.ctrlKey
    if (sendOnEnter ? !e.shiftKey && !modifier : modifier) {
      e.preventDefault()
      submit()
    }
  }

  const onPaste = (e) => {
    if (e.clipboardData?.files?.length) {
      e.preventDefault()
      addFiles(e.clipboardData.files)
    }
  }

  return (
    <div className="shrink-0 px-4 pb-4 pt-1">
      <div className="mx-auto w-full max-w-chat">
        {needsKey && (
          <div className="mb-2 text-center text-xs text-amber-600 dark:text-amber-400">
            {model.provider} için API anahtarı yok —{' '}
            <button className="underline underline-offset-2" onClick={() => openSettings('keys')}>
              Ayarlar’dan ekleyin
            </button>
            .
          </div>
        )}
        <div className="composer-box rounded-2xl border border-border bg-surface-2 shadow-lg shadow-black/5 focus-within:border-border-strong dark:shadow-black/20">
          {attachments.length > 0 && (
            <div className="px-3 pt-3">
              <Attachments items={attachments} onRemove={removeAttachment} />
            </div>
          )}
          <textarea
            id="composer-input"
            ref={taRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            rows={1}
            autoFocus
            placeholder={model ? `${model.label} ile mesajlaş…` : 'Bir mesaj yazın…'}
            className="chat-text block w-full resize-none bg-transparent px-4 pt-3.5 text-content-primary placeholder:text-content-tertiary focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
            <div className="flex min-w-0 items-center gap-1">
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ''
                }}
              />
              <button
                className="icon-btn h-8 w-8 shrink-0"
                title={
                  supports(model, 'vision')
                    ? 'Görsel, PDF veya dosya ekle (sürükle-bırak / yapıştır da olur)'
                    : 'PDF, metin veya kod dosyası ekle'
                }
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip size={17} />
              </button>
              <ModelSelector />
              <ThinkToggle model={model} prefs={prefs} />
              <ModelParams model={model} prefs={prefs} />
              <CollectionPicker />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <MemoryIndicator model={model} />
              <ContextMeter model={model} prefs={prefs} />
              {streaming ? (
                <button
                  onClick={stop}
                  className="btn h-8 w-8 rounded-lg bg-surface-3 text-content-primary animate-spin-in hover:bg-border-strong"
                  title="Durdur (Esc)"
                >
                  <Square size={14} className="fill-current" />
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={!canSend}
                  className="btn group/send h-8 w-8 rounded-lg bg-accent text-white shadow-sm shadow-accent/30 hover:bg-accent-hover hover:shadow-md hover:shadow-accent/40 disabled:bg-surface-3 disabled:text-content-tertiary disabled:shadow-none"
                  title="Gönder"
                >
                  <ArrowUp size={18} className="transition-transform duration-200 group-hover/send:-translate-y-0.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="mt-2 text-center text-[0.6875rem] text-content-tertiary">
          {model?.local
            ? 'Yerel model — her şey bu bilgisayarda çalışır. Modeller hata yapabilir.'
            : 'Modeller hata yapabilir. Sohbetler yerel olarak saklanır.'}
        </p>
      </div>
    </div>
  )
}

/* ------------------------- 💡 thinking toggle ------------------------- */

function ThinkToggle({ model, prefs }) {
  const toggleThink = useStore((s) => s.toggleThink)
  if (!model) return null

  const supported = supports(model, 'thinking')
  const think = effectiveThink(model, prefs)
  const on = supported && think !== false
  const levels = Boolean(model.thinkLevels)
  const label = levels ? `Düşünme: ${THINK_LEVEL_LABELS[think]}` : on ? 'Düşünme açık' : 'Düşünme kapalı'

  const title = !supported
    ? 'Bu model düşünme (reasoning) modunu desteklemiyor'
    : levels
      ? `Düşünme seviyesi: ${THINK_LEVEL_LABELS[think]} — değiştirmek için tıklayın (${ALT}+T). Bu model düşünmeyi tamamen kapatamaz.`
      : `${on ? 'Düşünme açık' : 'Düşünme kapalı'} — ${on ? 'kapatmak' : 'açmak'} için tıklayın (${ALT}+T). Bu model için hatırlanır.`

  return (
    <button
      onClick={toggleThink}
      disabled={!supported}
      title={title}
      aria-pressed={on}
      className={`btn h-8 shrink-0 gap-1.5 rounded-lg px-2 ${
        on
          ? 'bg-amber-400/15 text-amber-700 hover:bg-amber-400/25 dark:text-amber-300'
          : 'text-content-tertiary hover:bg-surface-3 hover:text-content-primary'
      }`}
    >
      {/* key → the icon remounts, replaying its animation on every switch */}
      {on ? (
        <Lightbulb key="on" size={16} fill="currentColor" fillOpacity={0.25} className="animate-bulb-on" />
      ) : (
        <LightbulbOff key="off" size={16} className="animate-pop" />
      )}
      <span className="hidden text-xs md:inline">{supported ? label : 'Düşünme yok'}</span>
    </button>
  )
}

/* ---------------------------- context meter --------------------------- */

function ContextMeter({ model, prefs }) {
  const messages = useStore((s) => s.messages)
  const running = useStore((s) => s.catalog.running)
  if (!model) return null

  let last = null
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'assistant' && (m.input_tokens || m.output_tokens)) {
      last = m
      break
    }
  }
  if (!last) return null

  const used = (last.input_tokens || 0) + (last.output_tokens || 0)
  const limit =
    prefs.options?.num_ctx ||
    running.find((r) => r.name === model.id)?.contextLength ||
    (model.local ? null : model.contextWindow)
  if (!limit) return null

  const pct = Math.min(1, used / limit)
  const r = 7
  const c = 2 * Math.PI * r
  const color =
    pct > 0.9 ? 'text-red-500' : pct > 0.75 ? 'text-amber-500' : 'text-content-tertiary'

  return (
    <div
      className={`flex items-center gap-1.5 text-[0.6875rem] ${color}`}
      title={
        `Bağlam: ${used.toLocaleString('tr-TR')} / ${limit.toLocaleString('tr-TR')} token` +
        (pct > 0.9
          ? '\nBağlam dolmak üzere — eski mesajlar modele ulaşmayabilir. Parametrelerden num_ctx değerini artırın ya da yeni sohbet açın.'
          : '')
      }
    >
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
      <span className="hidden sm:inline">
        {formatTokens(used)}/{formatTokens(limit)}
      </span>
    </div>
  )
}
