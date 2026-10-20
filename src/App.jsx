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
import LibraryModal from './components/LibraryModal.jsx'

export default function App() {
  const init = useStore((s) => s.init)
  const ready = useStore((s) => s.ready)
  const settingsOpen = useStore((s) => s.settingsOpen)
  const chatSettingsOpen = useStore((s) => s.chatSettingsOpen)
  const libraryOpen = useStore((s) => s.libraryOpen)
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
      // Only once data has loaded — before that the lock state isn't known yet.
      if (s.catalog.providers.length > 0 && !s.auth.locked) refreshCatalog()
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
      {/* Kept mounted so collapsing can animate; `inert` takes it out of tab order. */}
      <div
        inert={sidebarCollapsed ? '' : undefined}
        className={`shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          sidebarCollapsed ? 'w-0' : 'w-64'
        }`}
      >
        <Sidebar />
      </div>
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
      {libraryOpen && <LibraryModal />}
      <Toasts />
    </div>
  )
}
