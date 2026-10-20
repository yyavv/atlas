import { useEffect, useState } from 'react'
import { Brain, Check, Pencil, Plus, Search, Trash2, User, Sparkles, X } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { formatRelativeTime } from '../utils/format.js'
import { Section, Segmented } from './ui.jsx'

const MODES = [
  { value: 'auto', label: 'Otomatik' },
  { value: 'explicit', label: 'İstediğimde' },
  { value: 'off', label: 'Kapalı' },
]

const MODE_HELP = {
  auto: 'Söyledikleriniz ("bunu hatırla", "unut") ve kalıcı bilgiler (isim, meslek, tercihler, süren projeler) kaydedilir. Tek seferlik sorular ve konular kaydedilmez.',
  explicit: 'Yalnızca "bunu hatırla", "unutma", "bunu unut" gibi açıkça istediğinizde kaydedilir.',
  off: 'Bellek kullanılmaz ve modellere gönderilmez. Kayıtlı anılar silinmez.',
}

export default function MemoryTab() {
  const settings = useStore((s) => s.settings)
  const updateSetting = useStore((s) => s.updateSetting)
  const memories = useStore((s) => s.memories)
  const max = useStore((s) => s.memoryMax)
  const loadMemories = useStore((s) => s.loadMemories)
  const addMemory = useStore((s) => s.addMemory)
  const clearMemories = useStore((s) => s.clearMemories)
  const toast = useStore((s) => s.toast)
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    loadMemories()
  }, [loadMemories])

  const add = async (e) => {
    e.preventDefault()
    if (!draft.trim()) return
    try {
      await addMemory(draft.trim())
      setDraft('')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const q = query.trim().toLocaleLowerCase('tr')
  const shown = [...memories].reverse().filter((m) => !q || m.content.toLocaleLowerCase('tr').includes(q))
  const pct = Math.min(100, (memories.length / max) * 100)

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4">
        <Brain size={20} className="mt-0.5 shrink-0 text-accent" />
        <div className="text-sm text-content-secondary">
          <div className="font-medium text-content-primary">Bellek</div>
          Atlas sizinle ilgili kısa notları hatırlar ve her sohbette modele verir. Notlar şifreli veritabanında,
          bu bilgisayarda durur. Bir sohbette <span className="text-content-primary">“bunu hatırla”</span> ya da{' '}
          <span className="text-content-primary">“bunu unut”</span> demeniz yeterli.
        </div>
      </div>

      <Section title="Mod" desc={MODE_HELP[settings.memory]}>
        <Segmented value={settings.memory} onChange={(v) => updateSetting('memory', v)} options={MODES} />
      </Section>

      <Section
        title={`Hatırlananlar · ${memories.length}/${max}`}
        desc="Az ve öz olsun diye üst sınır var; dolunca yeni bilgi kaydedilmez."
        action={
          memories.length > 0 &&
          (confirmClear ? (
            <span className="flex items-center gap-1 text-xs">
              <span className="text-content-tertiary">Hepsi silinsin mi?</span>
              <button
                className="btn-ghost px-2 py-1 text-xs text-red-600 dark:text-red-400"
                onClick={async () => {
                  await clearMemories()
                  setConfirmClear(false)
                  toast('Bellek temizlendi')
                }}
              >
                Evet, sil
              </button>
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setConfirmClear(false)}>
                Vazgeç
              </button>
            </span>
          ) : (
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setConfirmClear(true)}>
              <Trash2 size={12} /> Tümünü sil
            </button>
          ))
        }
      >
        <div className="mb-3 h-1 overflow-hidden rounded-full bg-surface-3">
          <div
            className={`h-full rounded-full transition-all duration-500 ${pct >= 90 ? 'bg-amber-500' : 'bg-accent'}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <form onSubmit={add} className="mb-3 flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Elle ekle… örn. “Cevapları kısa ve Türkçe isterim.”"
            className="input flex-1"
          />
          <button type="submit" disabled={!draft.trim() || memories.length >= max} className="btn-accent px-3">
            <Plus size={14} /> Ekle
          </button>
        </form>

        {memories.length > 6 && (
          <div className="relative mb-2">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-content-tertiary" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Bellekte ara"
              className="input w-full pl-8"
            />
          </div>
        )}

        {memories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-content-tertiary">
            Henüz hatırlanan bir şey yok.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {shown.map((m) => (
              <MemoryRow key={m.id} memory={m} />
            ))}
            {shown.length === 0 && <li className="py-4 text-center text-sm text-content-tertiary">Sonuç yok.</li>}
          </ul>
        )}
      </Section>
    </div>
  )
}

function MemoryRow({ memory }) {
  const updateMemory = useStore((s) => s.updateMemory)
  const deleteMemory = useStore((s) => s.deleteMemory)
  const toast = useStore((s) => s.toast)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(memory.content)

  const save = async () => {
    const next = value.trim()
    if (!next || next === memory.content) return setEditing(false)
    try {
      await updateMemory(memory.id, next)
      setEditing(false)
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const auto = memory.source === 'auto'
  return (
    <li className="group flex items-start gap-2.5 rounded-lg border border-border bg-surface-2 px-3 py-2 animate-fade-in">
      <span
        className="mt-0.5 shrink-0 text-content-tertiary"
        title={auto ? 'Model kendisi kaydetti' : 'Siz istediniz / eklediniz'}
      >
        {auto ? <Sparkles size={13} /> : <User size={13} />}
      </span>
      {editing ? (
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
            if (e.key === 'Escape') {
              setValue(memory.content)
              setEditing(false)
            }
          }}
          className="input min-w-0 flex-1 py-1"
        />
      ) : (
        <div className="min-w-0 flex-1">
          <div className="text-sm text-content-primary">{memory.content}</div>
          <div className="text-[0.6875rem] text-content-tertiary">
            {auto ? 'Otomatik' : 'Siz'} · {formatRelativeTime(memory.updated_at)}
          </div>
        </div>
      )}
      <div className={`flex shrink-0 items-center ${editing ? '' : 'opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100'}`}>
        {editing ? (
          <>
            <button className="icon-btn h-7 w-7" title="Kaydet" onClick={save}>
              <Check size={14} />
            </button>
            <button
              className="icon-btn h-7 w-7"
              title="Vazgeç"
              onClick={() => {
                setValue(memory.content)
                setEditing(false)
              }}
            >
              <X size={14} />
            </button>
          </>
        ) : (
          <>
            <button className="icon-btn h-7 w-7" title="Düzenle" onClick={() => setEditing(true)}>
              <Pencil size={13} />
            </button>
            <button className="icon-btn h-7 w-7" title="Sil" onClick={() => deleteMemory(memory.id)}>
              <Trash2 size={13} />
            </button>
          </>
        )}
      </div>
    </li>
  )
}
