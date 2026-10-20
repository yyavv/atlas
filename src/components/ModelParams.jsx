import { useEffect, useRef, useState } from 'react'
import { SlidersHorizontal, RotateCcw, X } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { api } from '../services/api.js'

// Sampling sliders. `fallback` is shown when neither the user nor the
// model's Modelfile sets a value (Ollama's built-in defaults).
const SLIDERS = [
  { key: 'temperature', label: 'Sıcaklık', hint: 'Yüksek = daha yaratıcı, düşük = daha tutarlı', min: 0, max: 2, step: 0.05, fallback: 0.8 },
  { key: 'top_p', label: 'Top P', hint: 'Çekirdek örnekleme eşiği', min: 0, max: 1, step: 0.01, fallback: 0.9 },
  { key: 'top_k', label: 'Top K', hint: 'Her adımda değerlendirilen aday sayısı', min: 1, max: 200, step: 1, fallback: 40 },
  { key: 'min_p', label: 'Min P', hint: 'En olası tokene göre minimum olasılık', min: 0, max: 1, step: 0.01, fallback: 0, localOnly: true },
  { key: 'repeat_penalty', label: 'Tekrar cezası', hint: 'Kendini tekrar etmeyi azaltır', min: 0.5, max: 2, step: 0.01, fallback: 1.1, localOnly: true },
]

const CTX_SIZES = [2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144]

const KEEP_ALIVE = [
  { value: '', label: 'Varsayılan' },
  { value: '0', label: 'Yanıttan sonra boşalt' },
  { value: '5m', label: '5 dakika' },
  { value: '30m', label: '30 dakika' },
  { value: '1h', label: '1 saat' },
  { value: '-1', label: 'Sürekli bellekte tut' },
]

export default function ModelParams({ model, prefs }) {
  const [open, setOpen] = useState(false)
  const [defaults, setDefaults] = useState({})
  const ref = useRef(null)
  const setModelPrefs = useStore((s) => s.setModelPrefs)
  const resetModelPrefs = useStore((s) => s.resetModelPrefs)

  useEffect(() => {
    if (!open) return
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  // Show the model's own Modelfile defaults as the "unset" values.
  useEffect(() => {
    if (!open || !model?.local) {
      setDefaults({})
      return
    }
    let cancelled = false
    api
      .ollamaShow(model.id)
      .then((d) => !cancelled && setDefaults(d.parameters || {}))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open, model?.id, model?.local])

  if (!model) return null

  const options = prefs.options || {}
  const customized = Object.keys(options).length > 0 || prefs.system || prefs.keepAlive
  const setOption = (key, value) => setModelPrefs(model.key, { options: { [key]: value } })
  const sliders = SLIDERS.filter((f) => model.local || !f.localOnly)
  const ctxChoices = CTX_SIZES.filter((n) => !model.contextWindow || n <= model.contextWindow)

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`icon-btn relative h-8 w-8 ${open ? 'bg-surface-3 text-content-primary' : ''}`}
        title="Model parametreleri"
      >
        <SlidersHorizontal size={16} />
        {customized && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-accent" />}
      </button>

      {open && (
        <div className="popover absolute bottom-11 left-0 z-30 flex max-h-[min(36rem,75vh)] w-[21rem] flex-col overflow-hidden origin-bottom-left animate-pop-in">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <div className="min-w-0">
              <div className="text-sm font-medium text-content-primary">Parametreler</div>
              <div className="truncate text-[0.6875rem] text-content-tertiary">{model.label} için kaydedilir</div>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                className="icon-btn h-7 w-7"
                onClick={() => resetModelPrefs(model.key)}
                title="Varsayılanlara dön"
                disabled={!customized}
              >
                <RotateCcw size={14} />
              </button>
              <button className="icon-btn h-7 w-7" onClick={() => setOpen(false)} title="Kapat">
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {sliders.map((f) => (
              <Slider
                key={f.key}
                field={f}
                value={options[f.key]}
                modelDefault={defaults[f.key]}
                onChange={(v) => setOption(f.key, v)}
              />
            ))}

            {model.local && (
              <Field label="Bağlam uzunluğu (num_ctx)" hint="Modelin hatırlayabildiği token sayısı. Yükseltmek daha çok bellek kullanır.">
                <select
                  value={options.num_ctx ?? ''}
                  onChange={(e) => setOption('num_ctx', e.target.value ? Number(e.target.value) : undefined)}
                  className="input py-1.5"
                >
                  <option value="">Varsayılan{defaults.num_ctx ? ` (${defaults.num_ctx})` : ''}</option>
                  {ctxChoices.map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString('tr-TR')} token
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Maks. yanıt" hint="num_predict — boş: sınırsız">
                <NumberInput
                  value={options.num_predict}
                  placeholder={model.local ? 'Sınırsız' : '4096'}
                  onChange={(v) => setOption('num_predict', v)}
                />
              </Field>
              <Field label="Seed" hint="Aynı seed = tekrarlanabilir çıktı">
                <NumberInput value={options.seed} placeholder="Rastgele" onChange={(v) => setOption('seed', v)} />
              </Field>
            </div>

            {model.local && (
              <Field label="Bellekte tutma (keep_alive)" hint="Model son istekten sonra ne kadar yüklü kalsın.">
                <select
                  value={prefs.keepAlive ?? ''}
                  onChange={(e) => setModelPrefs(model.key, { keepAlive: e.target.value || undefined })}
                  className="input py-1.5"
                >
                  {KEEP_ALIVE.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <Field
              label="Model talimatı (system prompt)"
              hint="Bu model seçiliyken genel talimatın yerine geçer. Sohbete özel talimat varsa o önceliklidir."
            >
              <SystemDraft
                key={model.key}
                initial={prefs.system || ''}
                onCommit={(text) => setModelPrefs(model.key, { system: text || undefined })}
              />
            </Field>
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <div className="mb-1.5 text-xs font-medium text-content-secondary">{label}</div>
      {children}
      {hint && <div className="mt-1 text-[0.6875rem] leading-snug text-content-tertiary">{hint}</div>}
    </label>
  )
}

function Slider({ field, value, modelDefault, onChange }) {
  const isSet = value !== undefined
  const shown = isSet ? value : (modelDefault ?? field.fallback)
  return (
    <div title={field.hint}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-content-secondary">{field.label}</span>
        <span className="flex items-center gap-1.5 text-xs">
          <span className={isSet ? 'font-medium text-content-primary' : 'text-content-tertiary'}>
            {shown}
            {!isSet && ' (varsayılan)'}
          </span>
          {isSet && (
            <button className="icon-btn h-4 w-4" onClick={() => onChange(undefined)} title="Varsayılana dön">
              <X size={11} />
            </button>
          )}
        </span>
      </div>
      <input
        type="range"
        min={field.min}
        max={field.max}
        step={field.step}
        value={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full ${isSet ? '' : 'opacity-50'}`}
      />
    </div>
  )
}

function NumberInput({ value, placeholder, onChange }) {
  return (
    <input
      type="number"
      value={value ?? ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
      className="input py-1.5"
    />
  )
}

function SystemDraft({ initial, onCommit }) {
  const [draft, setDraft] = useState(initial)
  return (
    <textarea
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== initial && onCommit(draft.trim())}
      rows={3}
      placeholder="Ör. Sen kıdemli bir Python geliştiricisisin…"
      className="input resize-none leading-relaxed"
    />
  )
}
