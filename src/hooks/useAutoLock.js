import { useEffect } from 'react'
import { useStore } from '../store/useStore.js'

const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart']

// Lock the app after N minutes without user activity (never mid-generation).
export function useAutoLock() {
  const minutes = useStore((s) => s.settings.autoLockMinutes)
  const passwordSet = useStore((s) => s.auth.passwordSet)
  const locked = useStore((s) => s.auth.locked)

  useEffect(() => {
    if (!passwordSet || locked || !minutes) return
    let last = Date.now()
    const touch = () => {
      last = Date.now()
    }
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const timer = setInterval(() => {
      const s = useStore.getState()
      if (s.streaming) return touch()
      if (Date.now() - last > minutes * 60_000) s.lock()
    }, 10_000)
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, touch))
      clearInterval(timer)
    }
  }, [minutes, passwordSet, locked])
}
