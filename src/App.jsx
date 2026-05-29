import { useEffect } from 'react'
import { useStore } from './store/useStore.js'
import Sidebar from './components/Sidebar.jsx'
import ChatPage from './pages/ChatPage.jsx'
import SettingsModal from './components/SettingsModal.jsx'

export default function App() {
  const init = useStore((s) => s.init)
  const ready = useStore((s) => s.ready)
  const settingsOpen = useStore((s) => s.settingsOpen)
  const sidebarCollapsed = useStore((s) => s.sidebarCollapsed)

  useEffect(() => {
    init()
  }, [init])

  return (
    <div className="flex h-full w-full overflow-hidden bg-surface-0">
      {!sidebarCollapsed && <Sidebar />}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {ready ? (
          <ChatPage />
        ) : (
          <div className="flex flex-1 items-center justify-center text-content-tertiary text-sm">
            <span className="animate-pulse">Starting Atlas…</span>
          </div>
        )}
      </main>
      {settingsOpen && <SettingsModal />}
    </div>
  )
}
