import { useState, useEffect } from 'react'
import { X, Check, Trash2, KeyRound, SlidersHorizontal, BarChart3 } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { api } from '../services/api.js'
import { formatCost, formatTokens } from '../utils/format.js'

const TABS = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'keys', label: 'API Keys', icon: KeyRound },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
]

export default function SettingsModal() {
  const [tab, setTab] = useState('general')
  const closeSettings = useStore((s) => s.closeSettings)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeSettings()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [closeSettings])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fade-in-fast"
      onMouseDown={closeSettings}
    >
      <div
        className="flex h-[560px] max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-surface-1 shadow-2xl shadow-black/50 animate-fade-in"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Sidebar tabs */}
        <div className="w-48 shrink-0 border-r border-border bg-surface-0/40 p-3">
          <div className="px-2 pb-3 pt-1 text-sm font-semibold">Settings</div>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`mb-0.5 flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                tab === id
                  ? 'bg-surface-3 text-content-primary'
                  : 'text-content-secondary hover:bg-surface-2 hover:text-content-primary'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="relative min-w-0 flex-1 overflow-y-auto">
          <button
            onClick={closeSettings}
            className="icon-btn absolute right-3 top-3 h-8 w-8"
            title="Close"
          >
            <X size={18} />
          </button>
          <div className="p-6">
            {tab === 'general' && <GeneralTab />}
            {tab === 'keys' && <KeysTab />}
            {tab === 'usage' && <UsageTab />}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------- General ---------------------------- */

function GeneralTab() {
  const systemPrompt = useStore((s) => s.systemPrompt)
  const setSystemPrompt = useStore((s) => s.setSystemPrompt)
  const models = useStore((s) => s.catalog.models)
  const selectedModel = useStore((s) => s.selectedModel)
  const setModel = useStore((s) => s.setModel)
  const [draft, setDraft] = useState(systemPrompt)

  return (
    <div className="space-y-6">
      <Section title="Default model" desc="Used for new messages.">
        <select
          value={selectedModel || ''}
          onChange={(e) => setModel(e.target.value)}
          className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm focus:border-border-strong focus:outline-none"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </Section>

      <Section title="System prompt" desc="Sent at the start of every conversation.">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => setSystemPrompt(draft)}
          rows={5}
          placeholder="You are a helpful assistant…"
          className="w-full resize-none rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm leading-relaxed focus:border-border-strong focus:outline-none"
        />
      </Section>
    </div>
  )
}

/* ----------------------------- Keys ------------------------------ */

function KeysTab() {
  const providers = useStore((s) => s.catalog.providers)
  const keys = useStore((s) => s.catalog.keys)

  return (
    <div className="space-y-5">
      <p className="text-sm text-content-secondary">
        Keys are stored locally in your SQLite database and never leave this machine.
      </p>
      {providers.map((p) => (
        <KeyRow key={p.id} provider={p} configured={!!keys[p.id]} />
      ))}
    </div>
  )
}

function KeyRow({ provider, configured }) {
  const saveKey = useStore((s) => s.saveKey)
  const removeKey = useStore((s) => s.removeKey)
  const [value, setValue] = useState('')
  const [saved, setSaved] = useState(false)

  const save = async () => {
    if (!value.trim()) return
    await saveKey(provider.id, value.trim())
    setValue('')
    setSaved(true)
    setTimeout(() => setSaved(false), 1600)
  }

  return (
    <div className="rounded-xl border border-border bg-surface-2 p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-sm font-medium">{provider.label}</span>
        {configured ? (
          <span className="flex items-center gap-1 text-xs text-emerald-400">
            <Check size={13} /> Configured
          </span>
        ) : (
          <span className="text-xs text-content-tertiary">Not set</span>
        )}
      </div>
      <div className="flex gap-2">
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder={configured ? '••••••••  (enter a new key to replace)' : 'sk-ant-…'}
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm focus:border-border-strong focus:outline-none"
        />
        <button onClick={save} disabled={!value.trim()} className="btn-accent px-3.5 py-2">
          {saved ? <Check size={15} /> : 'Save'}
        </button>
        {configured && (
          <button
            onClick={() => removeKey(provider.id)}
            className="btn-ghost px-2.5 py-2"
            title="Remove key"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </div>
  )
}

/* ----------------------------- Usage ----------------------------- */

function UsageTab() {
  const [data, setData] = useState(null)
  useEffect(() => {
    api.getUsage().then(setData).catch(() => setData({ totals: {}, byModel: [] }))
  }, [])

  if (!data) return <p className="text-sm text-content-tertiary">Loading…</p>

  const { totals = {}, byModel = [] } = data

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Total cost" value={formatCost(totals.cost)} accent />
        <Stat label="Input tokens" value={formatTokens(totals.input_tokens)} />
        <Stat label="Output tokens" value={formatTokens(totals.output_tokens)} />
      </div>

      <Section title="By model">
        {byModel.length === 0 ? (
          <p className="text-sm text-content-tertiary">No usage recorded yet.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-xs text-content-tertiary">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Model</th>
                  <th className="px-3 py-2 text-right font-medium">In</th>
                  <th className="px-3 py-2 text-right font-medium">Out</th>
                  <th className="px-3 py-2 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {byModel.map((row) => (
                  <tr key={`${row.provider}/${row.model}`} className="border-t border-border">
                    <td className="px-3 py-2 text-content-primary">{row.model}</td>
                    <td className="px-3 py-2 text-right text-content-secondary">
                      {formatTokens(row.input_tokens)}
                    </td>
                    <td className="px-3 py-2 text-right text-content-secondary">
                      {formatTokens(row.output_tokens)}
                    </td>
                    <td className="px-3 py-2 text-right text-content-primary">
                      {formatCost(row.cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  )
}

/* --------------------------- primitives -------------------------- */

function Section({ title, desc, children }) {
  return (
    <div>
      <div className="mb-2">
        <h3 className="text-sm font-medium text-content-primary">{title}</h3>
        {desc && <p className="text-xs text-content-tertiary">{desc}</p>}
      </div>
      {children}
    </div>
  )
}

function Stat({ label, value, accent }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3.5">
      <div className="text-xs text-content-tertiary">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${accent ? 'text-accent' : 'text-content-primary'}`}>
        {value}
      </div>
    </div>
  )
}
