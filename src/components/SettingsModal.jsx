import { useState, useEffect, useRef } from 'react'
import {
  X,
  Check,
  Trash2,
  KeyRound,
  SlidersHorizontal,
  BarChart3,
  HardDrive,
  Palette,
  Keyboard,
  RefreshCw,
  Download,
  PowerOff,
  Sun,
  Moon,
  MonitorSmartphone,
  Loader2,
  Fingerprint,
  Brain,
  ShieldCheck,
  ShieldOff,
  Lock,
  Eye,
  EyeOff,
  Copy,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { api } from '../services/api.js'
import { formatCost, formatTokens, formatBytes, formatRelativeTime } from '../utils/format.js'
import { SHORTCUTS } from '../hooks/useShortcuts.js'
import { Modal, Section, Toggle, Segmented, Stat } from './ui.jsx'
import { CANCELLED } from '../services/biometric.js'
import CapabilityBadges from './CapabilityBadges.jsx'
import Markdown from './Markdown.jsx'
import MemoryTab from './MemoryTab.jsx'

const TABS = [
  { id: 'general', label: 'Genel', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Görünüm', icon: Palette },
  { id: 'memory', label: 'Bellek', icon: Brain },
  { id: 'ollama', label: 'Ollama', icon: HardDrive },
  { id: 'security', label: 'Güvenlik', icon: ShieldCheck },
  { id: 'keys', label: 'API Anahtarları', icon: KeyRound },
  { id: 'usage', label: 'Kullanım', icon: BarChart3 },
  { id: 'shortcuts', label: 'Kısayollar', icon: Keyboard },
]

export default function SettingsModal() {
  const tab = useStore((s) => s.settingsTab)
  const setTab = useStore((s) => s.setSettingsTab)
  const closeSettings = useStore((s) => s.closeSettings)

  return (
    <Modal onClose={closeSettings} className="flex h-[620px] max-h-[88vh] w-full max-w-3xl">
      {/* Sidebar tabs */}
      <div className="w-48 shrink-0 border-r border-border bg-surface-0/40 p-3">
        <div className="px-2 pb-3 pt-1 text-sm font-semibold">Ayarlar</div>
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
        <button onClick={closeSettings} className="icon-btn absolute right-3 top-3 h-8 w-8" title="Kapat">
          <X size={18} />
        </button>
        <div key={tab} className="p-6 animate-fade-in">
          {tab === 'general' && <GeneralTab />}
          {tab === 'appearance' && <AppearanceTab />}
          {tab === 'memory' && <MemoryTab />}
          {tab === 'ollama' && <OllamaTab />}
          {tab === 'security' && <SecurityTab />}
          {tab === 'keys' && <KeysTab />}
          {tab === 'usage' && <UsageTab />}
          {tab === 'shortcuts' && <ShortcutsTab />}
        </div>
      </div>
    </Modal>
  )
}

/* ---------------------------- General ---------------------------- */

const KEEP_ALIVE = [
  { value: '', label: 'Ollama varsayılanı (5 dk)' },
  { value: '0', label: 'Yanıttan hemen sonra boşalt' },
  { value: '30m', label: '30 dakika' },
  { value: '1h', label: '1 saat' },
  { value: '-1', label: 'Sürekli bellekte tut' },
]

function GeneralTab() {
  const settings = useStore((s) => s.settings)
  const updateSetting = useStore((s) => s.updateSetting)
  const models = useStore((s) => s.catalog.models)
  const selectedModel = useStore((s) => s.selectedModel)
  const setModel = useStore((s) => s.setModel)
  const [draft, setDraft] = useState(settings.systemPrompt)

  return (
    <div className="space-y-6">
      <Section title="Varsayılan model" desc="Yeni mesajlar için kullanılır.">
        <select value={selectedModel || ''} onChange={(e) => setModel(e.target.value)} className="input">
          <optgroup label="Yerel (Ollama)">
            {models
              .filter((m) => m.local)
              .map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
          </optgroup>
          <optgroup label="Bulut">
            {models
              .filter((m) => !m.local)
              .map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
          </optgroup>
        </select>
      </Section>

      <Section
        title="Genel talimat (system prompt)"
        desc="Her sohbetin başında gönderilir. Model ve sohbete özel talimatlar bunun yerine geçer."
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => updateSetting('systemPrompt', draft)}
          rows={5}
          placeholder="Sen yardımsever bir asistansın. Kullanıcıyla Türkçe konuş…"
          className="input resize-none leading-relaxed"
        />
        <p className="mt-1 text-[0.6875rem] text-content-tertiary">
          Değişkenler: <code>{'{{date}}'}</code> bugünün tarihi, <code>{'{{time}}'}</code> saat,{' '}
          <code>{'{{model}}'}</code> model adı.
        </p>
      </Section>

      <Section title="Davranış">
        <div className="divide-y divide-border rounded-xl border border-border bg-surface-2 px-4 py-1">
          <div className="py-2">
            <Toggle
              checked={settings.sendOnEnter}
              onChange={(v) => updateSetting('sendOnEnter', v)}
              label="Enter ile gönder"
              desc={settings.sendOnEnter ? 'Yeni satır için Shift+Enter' : 'Göndermek için Ctrl/⌘+Enter'}
            />
          </div>
          <div className="py-2">
            <Toggle
              checked={settings.autoTitle}
              onChange={(v) => updateSetting('autoTitle', v)}
              label="Başlığı modele yazdır"
              desc="İlk yanıttan sonra yerel model sohbete kısa bir başlık verir."
            />
          </div>
          <div className="py-2">
            <Toggle
              checked={settings.autoCompact}
              onChange={(v) => updateSetting('autoCompact', v)}
              label="Sohbeti otomatik sıkıştır"
              desc="Yerel modelde bağlam %80'e ulaşınca eski mesajlar özetlenir; mesajlar silinmez."
            />
          </div>
          <div className="py-2">
            <Toggle
              checked={settings.fileCreation}
              onChange={(v) => updateSetting('fileCreation', v)}
              label="Dosya oluşturma"
              desc="Model istendiğinde PDF, Word, Excel, CSV veya kod dosyası hazırlayabilir; sohbette indirme kartı olarak görünür."
            />
          </div>
          <div className="py-2">
            <Toggle
              checked={settings.expandThinking}
              onChange={(v) => updateSetting('expandThinking', v)}
              label="Düşünce sürecini açık göster"
              desc="Kapalıyken düşünme bloğu yanıt başlayınca katlanır."
            />
          </div>
          <div className="py-2">
            <Toggle
              checked={settings.showStats}
              onChange={(v) => updateSetting('showStats', v)}
              label="Yanıt istatistiklerini göster"
              desc="Token sayısı, tok/sn hızı ve süre."
            />
          </div>
        </div>
      </Section>

      <Section
        title="Modeli bellekte tutma süresi"
        desc="Ollama modelinin son istekten sonra RAM/VRAM'de ne kadar kalacağı. Modele özel ayar bunun yerine geçer."
      >
        <select value={settings.keepAlive} onChange={(e) => updateSetting('keepAlive', e.target.value)} className="input">
          {KEEP_ALIVE.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </Section>
    </div>
  )
}

/* -------------------------- Appearance --------------------------- */

const ACCENTS = [
  { id: 'terracotta', label: 'Kiremit', color: 'rgb(224 122 95)' },
  { id: 'blue', label: 'Mavi', color: 'rgb(59 130 246)' },
  { id: 'green', label: 'Yeşil', color: 'rgb(16 163 127)' },
  { id: 'violet', label: 'Mor', color: 'rgb(139 92 246)' },
  { id: 'rose', label: 'Gül', color: 'rgb(230 70 110)' },
]

function AppearanceTab() {
  const settings = useStore((s) => s.settings)
  const updateSetting = useStore((s) => s.updateSetting)

  return (
    <div className="space-y-6">
      <Section title="Tema">
        <Segmented
          value={settings.theme}
          onChange={(v) => updateSetting('theme', v)}
          options={[
            { value: 'dark', label: 'Koyu', icon: Moon },
            { value: 'light', label: 'Açık', icon: Sun },
            { value: 'system', label: 'Sistem', icon: MonitorSmartphone },
          ]}
        />
      </Section>

      <Section title="Vurgu rengi">
        <div className="flex flex-wrap gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              onClick={() => updateSetting('accent', a.id)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                settings.accent === a.id
                  ? 'border-border-strong bg-surface-3 text-content-primary'
                  : 'border-border text-content-secondary hover:bg-surface-2'
              }`}
            >
              <span className="grid h-4 w-4 place-items-center rounded-full" style={{ background: a.color }}>
                {settings.accent === a.id && <Check size={10} className="text-white" />}
              </span>
              {a.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Arayüz boyutu" desc="Tüm uygulamayı (menüler, düğmeler, metinler) büyütür ya da küçültür.">
        <Segmented
          value={settings.uiScale}
          onChange={(v) => updateSetting('uiScale', v)}
          options={SIZE_OPTIONS}
        />
      </Section>

      <Section title="Mesaj yazısı" desc="Yalnızca sohbet mesajlarını ve mesaj kutusunu etkiler.">
        <div className="space-y-3">
          <Row label="Boyut">
            <Segmented
              value={settings.chatFontSize}
              onChange={(v) => updateSetting('chatFontSize', v)}
              options={SIZE_OPTIONS}
            />
          </Row>
          <Row label="Yazı tipi">
            <Segmented
              value={settings.chatFont}
              onChange={(v) => updateSetting('chatFont', v)}
              options={[
                { value: 'sans', label: 'Sans' },
                { value: 'serif', label: 'Serif' },
                { value: 'mono', label: 'Mono' },
              ]}
            />
          </Row>
          <Row label="Satır aralığı">
            <Segmented
              value={settings.lineHeight}
              onChange={(v) => updateSetting('lineHeight', v)}
              options={[
                { value: 'compact', label: 'Sıkı' },
                { value: 'normal', label: 'Normal' },
                { value: 'relaxed', label: 'Ferah' },
              ]}
            />
          </Row>
        </div>
        <div className="mt-3 rounded-xl border border-border bg-surface-0 px-4 py-3">
          <div className="mb-1 text-[0.6875rem] uppercase tracking-wide text-content-tertiary">Önizleme</div>
          <Markdown content={PREVIEW_TEXT} />
        </div>
      </Section>

      <Section title="Sohbet genişliği">
        <Segmented
          value={settings.chatWidth}
          onChange={(v) => updateSetting('chatWidth', v)}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'wide', label: 'Geniş' },
            { value: 'full', label: 'Tam' },
          ]}
        />
      </Section>

      <Section title="Animasyonlar" desc="“Sistem”, işletim sisteminizdeki “hareketi azalt” tercihine uyar.">
        <Segmented
          value={settings.motion}
          onChange={(v) => updateSetting('motion', v)}
          options={[
            { value: 'system', label: 'Sistem' },
            { value: 'full', label: 'Açık' },
            { value: 'reduced', label: 'Kapalı' },
          ]}
        />
      </Section>

      <button
        className="btn-ghost px-3 py-1.5 text-xs"
        onClick={() =>
          Object.entries(APPEARANCE_DEFAULTS).forEach(([k, v]) => updateSetting(k, v))
        }
      >
        Görünümü varsayılana döndür
      </button>
    </div>
  )
}

const SIZE_OPTIONS = [
  { value: 'sm', label: 'Küçük' },
  { value: 'md', label: 'Normal' },
  { value: 'lg', label: 'Büyük' },
  { value: 'xl', label: 'Çok büyük' },
]

const APPEARANCE_DEFAULTS = {
  uiScale: 'md',
  chatFontSize: 'md',
  chatFont: 'sans',
  lineHeight: 'normal',
  chatWidth: 'normal',
  motion: 'system',
}

const PREVIEW_TEXT =
  'Merhaba! Bu, mesajların **nasıl görüneceğinin** bir örneği. Satır içi `kod`, ' +
  'listeler ve formüller ($E = mc^2$) seçtiğiniz boyut ve yazı tipiyle gösterilir.'

function Row({ label, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm text-content-secondary">{label}</span>
      {children}
    </div>
  )
}

/* ---------------------------- Security --------------------------- */

const AUTO_LOCK = [
  { value: 0, label: 'Kapalı' },
  { value: 5, label: '5 dakika' },
  { value: 15, label: '15 dakika' },
  { value: 30, label: '30 dakika' },
  { value: 60, label: '1 saat' },
]

function SecurityTab() {
  const auth = useStore((s) => s.auth)
  const settings = useStore((s) => s.settings)
  const updateSetting = useStore((s) => s.updateSetting)
  const lock = useStore((s) => s.lock)
  const toast = useStore((s) => s.toast)

  return (
    <div className="space-y-6">
      <div
        className={`flex items-start gap-3 rounded-xl border p-4 ${
          auth.passwordSet ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-border bg-surface-2'
        }`}
      >
        {auth.passwordSet ? (
          <ShieldCheck size={20} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <ShieldOff size={20} className="mt-0.5 shrink-0 text-content-tertiary" />
        )}
        <div className="min-w-0 text-sm">
          <div className="font-medium text-content-primary">
            {auth.passwordSet ? 'Veriler şifreli' : 'Şifre ayarlı değil'}
          </div>
          <p className="mt-0.5 text-content-secondary">
            {auth.passwordSet
              ? 'Sohbetler, ayarlar ve API anahtarları diskte AES-256 (SQLCipher) ile şifreli. Uygulama her açılışta şifre ister.'
              : 'Bir şifre ayarlarsanız tüm veritabanı (sohbetler, ekler, ayarlar, API anahtarları) diskte şifrelenir ve uygulama açılışta kilitli başlar.'}
          </p>
          {auth.dbPath && (
            <button
              className="mt-2 flex max-w-full items-center gap-1.5 text-left font-mono text-[0.6875rem] text-content-tertiary hover:text-content-primary"
              title="Yolu kopyala"
              onClick={() => navigator.clipboard?.writeText(auth.dbPath).then(() => toast('Yol kopyalandı'))}
            >
              <Copy size={11} className="shrink-0" />
              <span className="truncate">{auth.dbPath}</span>
            </button>
          )}
        </div>
      </div>

      <PasswordForm passwordSet={auth.passwordSet} />

      {auth.passwordSet && <BiometricSection />}

      {auth.passwordSet && (
        <>
          <Section title="Otomatik kilit" desc="Bu süre boyunca işlem yapılmazsa uygulama kilitlenir.">
            <select
              value={settings.autoLockMinutes}
              onChange={(e) => updateSetting('autoLockMinutes', Number(e.target.value))}
              className="input"
            >
              {AUTO_LOCK.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Section>
          <button className="btn-ghost border border-border px-3 py-2" onClick={lock}>
            <Lock size={14} /> Şimdi kilitle
          </button>
        </>
      )}
    </div>
  )
}

function BiometricSection() {
  const bio = useStore((s) => s.biometric)
  const enableBiometric = useStore((s) => s.enableBiometric)
  const disableBiometric = useStore((s) => s.disableBiometric)
  const toast = useStore((s) => s.toast)
  const [asking, setAsking] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (!bio.available) return null
  const name = bio.touchId ? 'Touch ID' : 'Mac ile doğrulama'

  const onToggle = async (on) => {
    setError(null)
    if (on) return setAsking(true)
    await disableBiometric()
    toast(`${name} kapatıldı`)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError(null)
    try {
      await enableBiometric(password)
      setAsking(false)
      setPassword('')
      toast(`${name} açıldı — artık kilidi parmak izinizle açabilirsiniz`)
    } catch (err) {
      if (err !== CANCELLED) setError(err.code === 'WRONG_PASSWORD' ? 'Şifre yanlış.' : String(err.message || err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3">
      <Toggle
        checked={bio.enabled || asking}
        onChange={onToggle}
        label={
          <span className="flex items-center gap-1.5">
            <Fingerprint size={15} className="text-accent" /> {name} ile kilit aç
          </span>
        }
        desc="Şifre macOS Anahtar Zinciri’nde saklanır; yalnızca parmak izi (ya da Mac şifreniz) doğrulanınca kullanılır."
      />
      {asking && !bio.enabled && (
        <form onSubmit={submit} className="mt-3 flex gap-2 animate-fade-in">
          <input
            autoFocus
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setError(null)
            }}
            placeholder="Mevcut şifre"
            className={`input flex-1 ${error ? 'border-red-500/60' : ''}`}
          />
          <button type="submit" disabled={!password || busy} className="btn-accent px-3">
            {busy ? <Loader2 size={14} className="animate-spin" /> : 'Etkinleştir'}
          </button>
          <button type="button" className="btn-ghost px-3" onClick={() => setAsking(false)}>
            Vazgeç
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}

function PasswordForm({ passwordSet }) {
  const setPassword = useStore((s) => s.setPassword)
  const toast = useStore((s) => s.toast)
  const [mode, setMode] = useState(passwordSet ? 'change' : 'set')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => setMode(passwordSet ? 'change' : 'set'), [passwordSet])

  const removing = mode === 'remove'
  const mismatch = !removing && confirm && next !== confirm
  const tooShort = !removing && next && next.length < 4
  const canSubmit =
    !busy &&
    (removing ? current : next && next === confirm && next.length >= 4 && (mode === 'set' || current))

  const submit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      await setPassword(current, removing ? '' : next)
      toast(
        mode === 'set'
          ? 'Şifre ayarlandı — veriler şifrelendi'
          : removing
            ? 'Şifre kaldırıldı — veriler artık şifresiz'
            : 'Şifre değiştirildi',
      )
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const type = show ? 'text' : 'password'

  return (
    <Section
      title={mode === 'set' ? 'Şifre ayarla' : removing ? 'Şifreyi kaldır' : 'Şifreyi değiştir'}
      action={
        passwordSet && (
          <Segmented
            value={mode}
            onChange={(v) => {
              setMode(v)
              setError(null)
            }}
            options={[
              { value: 'change', label: 'Değiştir' },
              { value: 'remove', label: 'Kaldır' },
            ]}
          />
        )
      }
    >
      <form onSubmit={submit} className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-4">
        {passwordSet && (
          <input
            type={type}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="Mevcut şifre"
            autoComplete="current-password"
            className="input bg-surface-1"
          />
        )}
        {!removing && (
          <>
            <div className="relative">
              <input
                type={type}
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder="Yeni şifre (en az 4 karakter)"
                autoComplete="new-password"
                className="input bg-surface-1 pr-10"
              />
              <button
                type="button"
                className="icon-btn absolute right-1.5 top-1/2 h-7 w-7 -translate-y-1/2"
                onClick={() => setShow((v) => !v)}
                title={show ? 'Gizle' : 'Göster'}
              >
                {show ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <input
              type={type}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Yeni şifre (tekrar)"
              autoComplete="new-password"
              className="input bg-surface-1"
            />
            {next && <StrengthBar password={next} />}
          </>
        )}

        {(mismatch || tooShort || error) && (
          <p className="text-xs text-red-600 dark:text-red-400">
            {error || (tooShort ? 'Şifre en az 4 karakter olmalı.' : 'Şifreler eşleşmiyor.')}
          </p>
        )}

        <p className="text-[0.6875rem] leading-relaxed text-amber-700 dark:text-amber-400">
          {removing
            ? 'Şifre kaldırılınca veritabanı şifresiz hale gelir ve dosyayı açan herkes sohbetleri okuyabilir.'
            : 'Önemli: Şifre hiçbir yerde saklanmaz. Unutursanız verilerinizi kurtarmanın yolu yoktur.'}
        </p>

        <button
          type="submit"
          disabled={!canSubmit}
          className={`btn w-full py-2 ${
            removing ? 'bg-red-500/15 text-red-600 hover:bg-red-500/25 dark:text-red-400' : 'bg-accent text-white hover:bg-accent-hover'
          }`}
        >
          {busy ? (
            <Loader2 size={15} className="animate-spin" />
          ) : mode === 'set' ? (
            'Şifreyi ayarla ve verileri şifrele'
          ) : removing ? (
            'Şifreyi kaldır'
          ) : (
            'Şifreyi değiştir'
          )}
        </button>
      </form>
    </Section>
  )
}

// Rough strength estimate: length + character variety.
function StrengthBar({ password }) {
  let score = 0
  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (/[a-zçğıöşü]/.test(password) && /[A-ZÇĞİÖŞÜ]/.test(password)) score++
  if (/\d/.test(password)) score++
  if (/[^\p{L}\d]/u.test(password)) score++
  const level = score <= 1 ? 0 : score <= 3 ? 1 : 2
  const labels = ['Zayıf', 'Orta', 'Güçlü']
  const colors = ['bg-red-500', 'bg-amber-500', 'bg-emerald-500']
  return (
    <div className="flex items-center gap-2">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i <= level ? colors[level] : 'bg-surface-3'}`} />
        ))}
      </div>
      <span className="text-[0.6875rem] text-content-tertiary">{labels[level]}</span>
    </div>
  )
}

/* ----------------------------- Ollama ---------------------------- */

const SUGGESTED_MODELS = ['gemma3:4b', 'gemma3:12b', 'qwen3:8b', 'llama3.2:3b', 'deepseek-r1:8b', 'gpt-oss:20b', 'qwen2.5-coder:7b']

function OllamaTab() {
  const settings = useStore((s) => s.settings)
  const updateSetting = useStore((s) => s.updateSetting)
  const ollama = useStore((s) => s.catalog.ollama)
  const models = useStore((s) => s.catalog.models)
  const running = useStore((s) => s.catalog.running)
  const loading = useStore((s) => s.catalogLoading)
  const refreshCatalog = useStore((s) => s.refreshCatalog)
  const [url, setUrl] = useState(settings.ollamaUrl)

  const local = models.filter((m) => m.local)
  const runningByName = new Map(running.map((r) => [r.name, r]))
  const totalSize = local.reduce((sum, m) => sum + (m.details?.size || 0), 0)

  return (
    <div className="space-y-6">
      <Section title="Bağlantı" desc="Ollama sunucusunun adresi. Boş bırakılırsa OLLAMA_HOST ya da http://127.0.0.1:11434 kullanılır.">
        <div className="flex gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && updateSetting('ollamaUrl', url.trim())}
            placeholder="http://127.0.0.1:11434"
            className="input min-w-0 flex-1"
          />
          <button
            className="btn-accent px-3.5 py-2"
            onClick={() => (url.trim() !== settings.ollamaUrl ? updateSetting('ollamaUrl', url.trim()) : refreshCatalog())}
          >
            {url.trim() !== settings.ollamaUrl ? 'Kaydet' : 'Test et'}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs">
          {loading ? (
            <span className="flex items-center gap-1.5 text-content-tertiary">
              <Loader2 size={12} className="animate-spin" /> Kontrol ediliyor…
            </span>
          ) : ollama?.online ? (
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Bağlı — Ollama {ollama.version} ({ollama.url})
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Bağlanılamadı ({ollama?.url}). `ollama serve` çalışıyor mu?
            </span>
          )}
        </div>
      </Section>

      {ollama?.online && (
        <>
          <PullModel />

          <Section
            title={`Yüklü modeller (${local.length})`}
            desc={local.length ? `Toplam ${formatBytes(totalSize)}` : undefined}
            action={
              <button className="btn-ghost px-2 py-1 text-xs" onClick={refreshCatalog} disabled={loading}>
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Yenile
              </button>
            }
          >
            {local.length === 0 ? (
              <p className="text-sm text-content-tertiary">Henüz model yok. Yukarıdan indirebilirsiniz.</p>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {local.map((m) => (
                  <InstalledModel key={m.key} model={m} running={runningByName.get(m.id)} />
                ))}
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  )
}

function InstalledModel({ model, running }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const refreshCatalog = useStore((s) => s.refreshCatalog)
  const refreshRunning = useStore((s) => s.refreshRunning)
  const toast = useStore((s) => s.toast)
  const d = model.details || {}

  const unload = async () => {
    setBusy(true)
    try {
      await api.ollamaUnload(model.id)
      toast(`${model.label} bellekten boşaltıldı`)
      await refreshRunning()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!confirm) return setConfirm(true)
    setBusy(true)
    try {
      await api.ollamaDelete(model.id)
      toast(`${model.label} silindi`)
      await refreshCatalog()
    } catch (err) {
      toast(err.message, 'error')
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <div className="flex items-center gap-3 bg-surface-2 px-3.5 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {running && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />}
          <span className="truncate text-sm font-medium text-content-primary">{model.label}</span>
          <CapabilityBadges capabilities={model.capabilities} compact />
        </div>
        <div className="mt-0.5 truncate text-[0.6875rem] text-content-tertiary">
          {[
            d.parameterSize,
            d.quantization,
            formatBytes(d.size),
            model.contextWindow ? `${formatTokens(model.contextWindow)} bağlam` : null,
            d.modifiedAt ? formatRelativeTime(new Date(d.modifiedAt).getTime()) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          {running && (
            <span className="text-emerald-600 dark:text-emerald-400">
              {' '}
              · bellekte ({formatBytes(running.sizeVram || running.size)}
              {running.contextLength ? `, ${formatTokens(running.contextLength)} ctx` : ''})
            </span>
          )}
        </div>
      </div>
      {running && (
        <button className="btn-ghost px-2 py-1.5" onClick={unload} disabled={busy} title="Bellekten boşalt">
          <PowerOff size={14} />
        </button>
      )}
      <button
        className={`btn px-2 py-1.5 ${
          confirm
            ? 'bg-red-500/15 text-red-600 hover:bg-red-500/25 dark:text-red-400'
            : 'text-content-tertiary hover:bg-surface-3 hover:text-red-500'
        }`}
        onClick={remove}
        onMouseLeave={() => setConfirm(false)}
        disabled={busy}
        title="Modeli sil"
      >
        <Trash2 size={14} />
        {confirm && <span className="text-xs">Sil?</span>}
      </button>
    </div>
  )
}

function PullModel() {
  const [name, setName] = useState('')
  const [progress, setProgress] = useState(null)
  const abortRef = useRef(null)
  const refreshCatalog = useStore((s) => s.refreshCatalog)
  const toast = useStore((s) => s.toast)

  // Abort an in-flight download if the settings window is closed.
  useEffect(() => () => abortRef.current?.abort(), [])

  const pull = async (modelName = name) => {
    const target = modelName.trim()
    if (!target || progress) return
    const controller = new AbortController()
    abortRef.current = controller
    setProgress({ name: target, status: 'Başlatılıyor…' })
    try {
      await api.ollamaPull(target, {
        signal: controller.signal,
        onProgress: (p) =>
          setProgress({
            name: target,
            status: p.status,
            completed: p.completed,
            total: p.total,
          }),
      })
      toast(`${target} indirildi`)
      setName('')
      await refreshCatalog()
    } catch (err) {
      if (err.name !== 'AbortError') toast(`İndirme başarısız: ${err.message}`, 'error')
    } finally {
      abortRef.current = null
      setProgress(null)
    }
  }

  const pct = progress?.total ? Math.round(((progress.completed || 0) / progress.total) * 100) : null

  return (
    <Section
      title="Model indir"
      desc={
        <>
          Ollama kütüphanesinden bir model adı girin (ör. <code>gemma3:12b</code>). Hugging Face GGUF için{' '}
          <code>hf.co/kullanıcı/depo</code>.
        </>
      }
    >
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && pull()}
          disabled={Boolean(progress)}
          placeholder="model:etiket"
          className="input min-w-0 flex-1 font-mono"
        />
        {progress ? (
          <button className="btn-ghost border border-border px-3.5 py-2" onClick={() => abortRef.current?.abort()}>
            İptal
          </button>
        ) : (
          <button className="btn-accent px-3.5 py-2" onClick={() => pull()} disabled={!name.trim()}>
            <Download size={15} /> İndir
          </button>
        )}
      </div>

      {progress ? (
        <div className="mt-3 rounded-xl border border-border bg-surface-2 p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="truncate font-medium text-content-primary">{progress.name}</span>
            <span className="text-content-tertiary">
              {pct !== null ? `${pct}% · ${formatBytes(progress.completed)} / ${formatBytes(progress.total)}` : ''}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className={`progress-stripes h-full rounded-full bg-accent transition-[width] duration-300 ${pct === null ? 'w-1/3' : ''}`}
              style={pct !== null ? { width: `${pct}%` } : undefined}
            />
          </div>
          <div className="mt-1.5 truncate text-[0.6875rem] text-content-tertiary">{progress.status}</div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SUGGESTED_MODELS.map((m) => (
            <button
              key={m}
              onClick={() => setName(m)}
              className="rounded-full border border-border px-2.5 py-1 font-mono text-[0.6875rem] text-content-secondary transition-colors hover:border-border-strong hover:text-content-primary"
            >
              {m}
            </button>
          ))}
        </div>
      )}
    </Section>
  )
}

/* ----------------------------- Keys ------------------------------ */

function KeysTab() {
  const providers = useStore((s) => s.catalog.providers)
  const keys = useStore((s) => s.catalog.keys)

  return (
    <div className="space-y-5">
      <p className="text-sm text-content-secondary">
        Yerel Ollama modelleri anahtar gerektirmez. Bulut sağlayıcıların anahtarları yerel SQLite veritabanında
        saklanır ve bu bilgisayardan çıkmaz.
      </p>
      {providers
        .filter((p) => p.requiresKey)
        .map((p) => (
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
          <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
            <Check size={13} /> Ayarlı
          </span>
        ) : (
          <span className="text-xs text-content-tertiary">Ayarlı değil</span>
        )}
      </div>
      <div className="flex gap-2">
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder={configured ? '••••••••  (değiştirmek için yeni anahtar girin)' : 'sk-ant-…'}
          className="input min-w-0 flex-1 bg-surface-1"
        />
        <button onClick={save} disabled={!value.trim()} className="btn-accent px-3.5 py-2">
          {saved ? <Check size={15} /> : 'Kaydet'}
        </button>
        {configured && (
          <button onClick={() => removeKey(provider.id)} className="btn-ghost px-2.5 py-2" title="Anahtarı sil">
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
    api
      .getUsage()
      .then(setData)
      .catch(() => setData({ totals: {}, byModel: [] }))
  }, [])

  if (!data) return <p className="text-sm text-content-tertiary">Yükleniyor…</p>

  const { totals = {}, byModel = [] } = data
  const hasCost = byModel.some((r) => r.cost > 0)

  return (
    <div className="space-y-5">
      <div className={`grid gap-3 ${hasCost ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <Stat label="Girdi token" value={formatTokens(totals.input_tokens)} />
        <Stat label="Çıktı token" value={formatTokens(totals.output_tokens)} accent={!hasCost} />
        {hasCost && <Stat label="Bulut maliyeti" value={formatCost(totals.cost)} accent />}
      </div>

      <Section title="Modele göre" desc="Yerel modeller ücretsizdir; maliyet yalnızca bulut modelleri için tahmin edilir.">
        {byModel.length === 0 ? (
          <p className="text-sm text-content-tertiary">Henüz kullanım kaydı yok.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-xs text-content-tertiary">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Model</th>
                  <th className="px-3 py-2 text-right font-medium">Girdi</th>
                  <th className="px-3 py-2 text-right font-medium">Çıktı</th>
                  {hasCost && <th className="px-3 py-2 text-right font-medium">Maliyet</th>}
                </tr>
              </thead>
              <tbody>
                {byModel.map((row) => (
                  <tr key={`${row.provider}/${row.model}`} className="border-t border-border">
                    <td className="max-w-0 truncate px-3 py-2 text-content-primary" title={row.model}>
                      <span className="mr-1.5 text-[0.6875rem] text-content-tertiary">{row.provider}</span>
                      {row.model}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-content-secondary">
                      {formatTokens(row.input_tokens)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-content-secondary">
                      {formatTokens(row.output_tokens)}
                    </td>
                    {hasCost && (
                      <td className="px-3 py-2 text-right tabular-nums text-content-primary">{formatCost(row.cost)}</td>
                    )}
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

/* --------------------------- Shortcuts --------------------------- */

function ShortcutsTab() {
  return (
    <Section title="Klavye kısayolları">
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
        {SHORTCUTS.map((s) => (
          <div key={s.label} className="flex items-center justify-between bg-surface-2 px-4 py-2.5">
            <span className="text-sm text-content-secondary">{s.label}</span>
            <span className="flex gap-1">
              {s.keys.map((k) => (
                <kbd key={k} className="kbd">
                  {k}
                </kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </Section>
  )
}
