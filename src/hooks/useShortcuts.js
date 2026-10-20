import { useEffect } from 'react'
import { useStore } from '../store/useStore.js'

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const MOD = isMac ? '⌘' : 'Ctrl'
export const ALT = isMac ? '⌥' : 'Alt'

export const SHORTCUTS = [
  { keys: [MOD, '⇧', 'O'], label: 'Yeni sohbet' },
  { keys: [MOD, 'K'], label: 'Sohbetlerde ara' },
  { keys: [MOD, 'B'], label: 'Kenar çubuğunu aç/kapat' },
  { keys: [MOD, ','], label: 'Ayarlar' },
  { keys: [MOD, 'L'], label: 'Uygulamayı kilitle (şifre ayarlıysa)' },
  { keys: [ALT, 'T'], label: 'Düşünme modunu aç/kapat (💡)' },
  { keys: [MOD, '⇧', 'C'], label: 'Son yanıtı kopyala' },
  { keys: ['Esc'], label: 'Yanıt üretimini durdur' },
  { keys: ['Enter'], label: 'Gönder (Ayarlar’dan değiştirilebilir)' },
  { keys: ['⇧', 'Enter'], label: 'Yeni satır' },
]

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      const s = useStore.getState()
      if (s.auth.locked) return
      const mod = isMac ? e.metaKey : e.ctrlKey
      const modalOpen = s.settingsOpen || s.chatSettingsOpen || s.libraryOpen

      if (e.key === 'Escape' && s.streaming && !modalOpen) {
        e.preventDefault()
        s.stop()
        return
      }
      // e.code: Option+T on macOS produces "†" in e.key.
      if (e.altKey && !mod && e.code === 'KeyT') {
        e.preventDefault()
        s.toggleThink()
        return
      }
      if (!mod) return

      if (e.shiftKey && e.code === 'KeyO') {
        e.preventDefault()
        s.newChat()
      } else if (!e.shiftKey && e.code === 'KeyK') {
        e.preventDefault()
        if (s.sidebarCollapsed) s.toggleSidebar()
        requestAnimationFrame(() => document.getElementById('chat-search')?.focus())
      } else if (!e.shiftKey && e.code === 'KeyB') {
        e.preventDefault()
        s.toggleSidebar()
      } else if (!e.shiftKey && e.code === 'KeyL' && s.auth.passwordSet) {
        e.preventDefault()
        s.lock()
      } else if (e.key === ',') {
        e.preventDefault()
        s.openSettings()
      } else if (e.shiftKey && e.code === 'KeyC') {
        const last = [...s.messages].reverse().find((m) => m.role === 'assistant' && m.content)
        if (last) {
          e.preventDefault()
          navigator.clipboard?.writeText(last.content).then(
            () => s.toast('Son yanıt kopyalandı'),
            () => {},
          )
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}
