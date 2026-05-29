import { PanelLeftOpen, SquarePen } from 'lucide-react'
import { useStore } from '../store/useStore.js'

export default function TopBar() {
  const sidebarCollapsed = useStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const newChat = useStore((s) => s.newChat)
  const chats = useStore((s) => s.chats)
  const activeChatId = useStore((s) => s.activeChatId)

  const active = chats.find((c) => c.id === activeChatId)

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
      {sidebarCollapsed && (
        <>
          <button className="icon-btn h-8 w-8" onClick={toggleSidebar} title="Open sidebar">
            <PanelLeftOpen size={17} />
          </button>
          <button className="icon-btn h-8 w-8" onClick={newChat} title="New chat">
            <SquarePen size={16} />
          </button>
        </>
      )}
      <div className="min-w-0 flex-1 px-1">
        <span className="truncate text-sm font-medium text-content-secondary">
          {active?.title || 'New chat'}
        </span>
      </div>
    </header>
  )
}
