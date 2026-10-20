import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Fingerprint, Loader2, Lock } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { CANCELLED } from '../services/biometric.js'
import Logo from './Logo.jsx'

export default function LockScreen() {
  const unlock = useStore((s) => s.unlock)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const bio = useStore((s) => s.biometric)
  const unlockWithBiometric = useStore((s) => s.unlockWithBiometric)
  const prompted = useRef(false)

  const tryBiometric = useCallback(async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await unlockWithBiometric()
    } catch (err) {
      if (err !== CANCELLED) setError(err.code === 'WRONG_PASSWORD' ? 'Kayıtlı şifre artık geçerli değil — şifrenizi girin.' : String(err.message || err))
      setBusy(false)
    }
  }, [busy, unlockWithBiometric])

  // Ask for Touch ID right away — or when the window next gets focus, so the
  // prompt doesn't pop up while nobody's looking (e.g. after an auto-lock).
  useEffect(() => {
    if (!bio.enabled || prompted.current) return
    const go = () => {
      if (prompted.current) return
      prompted.current = true
      tryBiometric()
    }
    if (document.hasFocus()) go()
    else window.addEventListener('focus', go, { once: true })
    return () => window.removeEventListener('focus', go)
  }, [bio.enabled, tryBiometric])

  const submit = async (e) => {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError(null)
    try {
      await unlock(password)
    } catch (err) {
      setError(err.code === 'WRONG_PASSWORD' ? 'Şifre yanlış.' : err.message)
      setAttempt((n) => n + 1)
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-surface-0 px-4">
      <form onSubmit={submit} className="w-full max-w-sm text-center animate-fade-in">
        <div className="relative mx-auto mb-5 h-[52px] w-[52px]">
          <div className="absolute inset-0 rounded-full bg-accent/40 blur-xl animate-halo" />
          <Logo size={52} className="relative animate-float" />
        </div>
        <h1 className="flex items-center justify-center gap-2 text-lg font-semibold text-content-primary">
          <Lock size={16} className="text-content-tertiary" /> Atlas kilitli
        </h1>
        <p className="mt-1 text-sm text-content-tertiary">
          {bio.enabled
            ? `Devam etmek için ${bio.touchId ? 'parmak izinizi kullanın' : 'Mac’inizle doğrulayın'} ya da şifrenizi girin.`
            : 'Devam etmek için şifrenizi girin.'}
        </p>

        <div
          key={attempt}
          className={`composer-box mt-6 flex items-center rounded-xl border bg-surface-2 pr-1.5 focus-within:border-border-strong ${
            error ? 'border-red-500/60 animate-shake' : 'border-border'
          }`}
        >
          <input
            autoFocus
            type={show ? 'text' : 'password'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setError(null)
            }}
            placeholder="Şifre"
            disabled={busy}
            className="min-w-0 flex-1 bg-transparent px-4 py-3 text-md text-content-primary placeholder:text-content-tertiary focus:outline-none"
          />
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={() => setShow((v) => !v)}
            title={show ? 'Gizle' : 'Göster'}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {error && <p className="mt-2 text-sm text-red-600 animate-fade-in dark:text-red-400">{error}</p>}

        <button type="submit" disabled={!password || busy} className="btn-accent mt-4 w-full py-2.5">
          {busy ? <Loader2 size={16} className="animate-spin" /> : 'Kilidi aç'}
        </button>

        {bio.enabled && (
          <button
            type="button"
            onClick={tryBiometric}
            disabled={busy}
            className="btn-ghost mt-2 w-full gap-2 border border-border py-2.5"
          >
            <Fingerprint size={17} className="text-accent" />
            {bio.touchId ? 'Touch ID ile aç' : 'Mac ile doğrula'}
          </button>
        )}

        <p className="mt-6 text-[0.6875rem] leading-relaxed text-content-tertiary">
          Sohbetleriniz bu şifreyle şifrelenmiştir (AES-256). Şifreyi unutursanız veriler kurtarılamaz.
        </p>
      </form>
    </div>
  )
}
