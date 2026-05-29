import { useState } from 'react'
import {
  Plus,
  Search,
  Settings,
  PanelLeftClose,
  MoreHorizontal,
  Pin,
  Pencil,
  Trash2,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { groupChatsByDate } from '../utils/format.js'

export default function Sidebar() {
  const chats = useStore((s) => s.chats)
  const activeChatId = useStore((s) => s.activeChatId)
  const searchQuery = useStore((s) => s.searchQuery)
  const setSearch = useStore((s) => s.setSearch)
  const newChat = useStore((s) => s.newChat)
  const selectChat = useStore((s) => s.selectChat)
  const openSettings = useStore((s) => s.openSettings)
  const toggleSidebar = useStore((s) => s.toggleSidebar)

  const groups = groupChatsByDate(chats)

  return (
    <aside className="flex h-full w-64 flex-col border-r border-border bg-surface-1">
      {/* Header */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <div className="flex items-center gap-2 px-1">
          <div className="grid h-6 w-6 place-items-center rounded-md bg-accent text-[13px] font-semibold text-white">
            A
          </div>
          <span className="text-sm font-semibold tracking-tight">Atlas</span>
        </div>
        <button className="icon-btn h-7 w-7" onClick={toggleSidebar} title="Collapse sidebar">
          <PanelLeftClose size={16} />
        </button>
      </div>

      {/* New chat */}
      <div className="px-3 pb-2">
        <button
          onClick={newChat}
          className="btn w-full justify-start gap-2 border border-border bg-surface-2 px-3 py-2 text-content-primary hover:bg-surface-3"
        >
          <Plus size={16} className="text-content-secondary" />
          New chat
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5 focus-within:border-border-strong">
          <Search size={15} className="text-content-tertiary" />
          <input
            value={searchQuery}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats"
            className="w-full bg-transparent py-2 text-sm text-content-primary placeholder:text-content-tertiary focus:outline-none"
          />
        </div>
      </div>

      {/* Chat list */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {groups.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-content-tertiary">
            {searchQuery ? 'No matching chats' : 'No chats yet'}
          </p>
        )}
        {groups.map(([label, list]) => (
          <div key={label} className="mb-1">
            <div className="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-content-tertiary">
              {label}
            </div>
            {list.map((chat) => (
              <ChatRow
                key={chat.id}
                chat={chat}
                active={chat.id === activeChatId}
                onSelect={() => selectChat(chat.id)}
              />
            ))}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-border p-2">
        <button
          onClick={openSettings}
          className="btn-ghost w-full justify-start gap-2 px-3 py-2"
        >
          <Settings size={16} />
          Settings
        </button>
      </div>
    </aside>
  )
}

function ChatRow({ chat, active, onSelect }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(chat.title)
  const renameChat = useStore((s) => s.renameChat)
  const deleteChat = useStore((s) => s.deleteChat)
  const togglePin = useStore((s) => s.togglePin)

  const commitRename = () => {
    const t = title.trim()
    if (t && t !== chat.title) renameChat(chat.id, t)
    else setTitle(chat.title)
    setRenaming(false)
  }

  if (renaming) {
    return (
      <div className="px-1">
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename()
            if (e.key === 'Escape') {
              setTitle(chat.title)
              setRenaming(false)
            }
          }}
          className="w-full rounded-md border border-border-strong bg-surface-2 px-2.5 py-1.5 text-sm focus:outline-none"
        />
      </div>
    )
  }

  return (
    <div
      className={`group relative flex items-center rounded-md px-2.5 py-2 text-sm transition-colors ${
        active
          ? 'bg-surface-3 text-content-primary'
          : 'text-content-secondary hover:bg-surface-2 hover:text-content-primary'
      }`}
    >
      <button onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        {chat.pinned ? <Pin size={12} className="shrink-0 text-accent" /> : null}
        <span className="truncate">{chat.title || 'New chat'}</span>
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation()
          setMenuOpen((v) => !v)
        }}
        className={`icon-btn h-6 w-6 shrink-0 ${
          menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <MoreHorizontal size={15} />
      </button>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-1 top-9 z-20 w-36 overflow-hidden rounded-lg border border-border bg-surface-2 py-1 shadow-xl shadow-black/40 animate-fade-in-fast">
            <MenuItem
              icon={<Pin size={14} />}
              label={chat.pinned ? 'Unpin' : 'Pin'}
              onClick={() => {
                togglePin(chat.id)
                setMenuOpen(false)
              }}
            />
            <MenuItem
              icon={<Pencil size={14} />}
              label="Rename"
              onClick={() => {
                setRenaming(true)
                setMenuOpen(false)
              }}
            />
            <MenuItem
              icon={<Trash2 size={14} />}
              label="Delete"
              danger
              onClick={() => {
                deleteChat(chat.id)
                setMenuOpen(false)
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

function MenuItem({ icon, label, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-sm transition-colors hover:bg-surface-3 ${
        danger ? 'text-red-400 hover:text-red-300' : 'text-content-secondary hover:text-content-primary'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}
