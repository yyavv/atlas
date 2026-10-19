import { useEffect } from 'react'
import { useStore } from './store/useStore.js'
import Sidebar from './components/Sidebar.jsx'
import ChatPage from './pages/ChatPage.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import ChatSettingsModal from './components/ChatSettingsModal.jsx'
import Toasts from './components/Toasts.jsx'
import { useAppearance } from './hooks/useAppearance.js'
import { useShortcuts } from './hooks/useShortcuts.js'
import { useAutoLock } from './hooks/useAutoLock.js'
import LockScreen from './components/LockScreen.jsx'

export default function App() {
  const init = useStore((s) => s.init)
  const ready = useStore((s) => s.ready)
  const settingsOpen = useStore((s) => s.settingsOpen)
  const chatSettingsOpen = useStore((s) => s.chatSettingsOpen)
  const sidebarCollapsed = useStore((s) => s.sidebarCollapsed)
  const refreshCatalog = useStore((s) => s.refreshCatalog)
  const locked = useStore((s) => s.auth.locked)

  useEffect(() => {
    init()
  }, [init])

  // Pick up models pulled/removed from the terminal when the window regains focus.
  useEffect(() => {
    const onFocus = () => {
      const s = useStore.getState()
      if (s.ready && !s.auth.locked) refreshCatalog()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshCatalog])

  useAppearance()
  useShortcuts()
  useAutoLock()

  if (locked) {
    return (
      <>
        <LockScreen />
        <Toasts />
      </>
    )
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-surface-0">
      {!sidebarCollapsed && <Sidebar />}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {ready ? (
          <ChatPage />
        ) : (
          <div className="flex flex-1 items-center justify-center text-content-tertiary text-sm">
            <span className="animate-pulse">Atlas başlatılıyor…</span>
          </div>
        )}
      </main>
      {settingsOpen && <SettingsModal />}
      {chatSettingsOpen && <ChatSettingsModal />}
      <Toasts />
    </div>
  )
}
