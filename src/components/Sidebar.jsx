import { useState } from 'react'
import {
  Plus,
  Search,
  Settings,
  PanelLeftClose,
  MoreHorizontal,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  X,
  Lock,
  Library,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { groupChatsByDate } from '../utils/format.js'
import { MOD } from '../hooks/useShortcuts.js'
import Logo from './Logo.jsx'

export default function Sidebar() {
  const chats = useStore((s) => s.chats)
  const activeChatId = useStore((s) => s.activeChatId)
  const searchQuery = useStore((s) => s.searchQuery)
  const setSearch = useStore((s) => s.setSearch)
  const newChat = useStore((s) => s.newChat)
  const selectChat = useStore((s) => s.selectChat)
  const openSettings = useStore((s) => s.openSettings)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const passwordSet = useStore((s) => s.auth.passwordSet)
  const lock = useStore((s) => s.lock)
  const streaming = useStore((s) => s.streaming)
  const openLibrary = useStore((s) => s.openLibrary)

  const groups = groupChatsByDate(chats)

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-surface-1">
      {/* Header */}
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <div className="flex items-center gap-2 px-1">
          <Logo size={24} />
          <span className="text-sm font-semibold tracking-tight">Atlas</span>
        </div>
        <button className="icon-btn h-7 w-7" onClick={toggleSidebar} title={`Kenar çubuğunu kapat (${MOD}+B)`}>
          <PanelLeftClose size={16} />
        </button>
      </div>

      {/* New chat */}
      <div className="px-3 pb-2">
        <button
          onClick={newChat}
          className="btn group w-full justify-start gap-2 border border-border bg-surface-2 px-3 py-2 text-content-primary hover:bg-surface-3"
        >
          <Plus size={16} className="text-content-secondary" />
          Yeni sohbet
          <span className="ml-auto text-[0.6875rem] text-content-tertiary opacity-0 transition-opacity group-hover:opacity-100">
            {MOD}⇧O
          </span>
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5 focus-within:border-border-strong">
          <Search size={15} className="shrink-0 text-content-tertiary" />
          <input
            id="chat-search"
            value={searchQuery}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
            placeholder={`Ara (${MOD}+K)`}
            className="w-full bg-transparent py-2 text-sm text-content-primary placeholder:text-content-tertiary focus:outline-none"
          />
          {searchQuery && (
            <button className="icon-btn h-5 w-5 shrink-0" onClick={() => setSearch('')} title="Temizle">
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Chat list */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {groups.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-content-tertiary">
            {searchQuery ? 'Eşleşen sohbet yok' : 'Henüz sohbet yok'}
          </p>
        )}
        {groups.map(([label, list]) => (
          <div key={label} className="mb-1">
            <div className="px-3 pb-1 pt-3 text-[0.6875rem] font-medium uppercase tracking-wide text-content-tertiary">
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
      <div className="space-y-0.5 border-t border-border p-2">
        <button onClick={openLibrary} className="btn-ghost w-full justify-start gap-2 px-3 py-2">
          <Library size={16} />
          Bilgi Bankası
        </button>
        <OllamaStatus />
        <div className="flex gap-0.5">
          <button onClick={() => openSettings()} className="btn-ghost flex-1 justify-start gap-2 px-3 py-2">
            <Settings size={16} />
            Ayarlar
            <span className="ml-auto text-[0.6875rem] text-content-tertiary">{MOD},</span>
          </button>
          {passwordSet && (
            <button
              onClick={lock}
              disabled={streaming}
              className="btn-ghost px-2.5 py-2"
              title={`Kilitle (${MOD}+L)`}
            >
              <Lock size={16} />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

function OllamaStatus() {
  const ollama = useStore((s) => s.catalog.ollama)
  const running = useStore((s) => s.catalog.running)
  const openSettings = useStore((s) => s.openSettings)
  const refreshCatalog = useStore((s) => s.refreshCatalog)

  return (
    <button
      onClick={() => (ollama?.online ? openSettings('ollama') : refreshCatalog())}
      title={ollama?.online ? ollama.url : `${ollama?.url || ''} — yeniden denemek için tıklayın`}
      className="btn-ghost w-full justify-start gap-2.5 px-3 py-2"
    >
      <span className="relative flex h-2 w-2 shrink-0">
        {ollama?.online && running?.length > 0 && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${
            ollama?.online ? 'bg-emerald-500' : 'bg-red-500'
          }`}
        />
      </span>
      <span className="truncate text-left">
        {ollama?.online ? `Ollama ${ollama.version || ''}` : 'Ollama çevrimdışı'}
      </span>
      {ollama?.online && running?.length > 0 && (
        <span className="ml-auto truncate text-[0.6875rem] text-content-tertiary">
          {running.length} yüklü
        </span>
      )}
    </button>
  )
}

function ChatRow({ chat, active, onSelect }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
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

  const closeMenu = () => {
    setMenuOpen(false)
    setConfirmDelete(false)
  }

  if (renaming) {
    return (
      <div className="px-1">
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitRename}
          onFocus={(e) => e.target.select()}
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
      <span
        className={`absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent transition-transform duration-200 ${
          active ? 'scale-y-100' : 'scale-y-0'
        }`}
      />
      <button
        onClick={onSelect}
        onDoubleClick={() => {
          setTitle(chat.title)
          setRenaming(true)
        }}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        {/* key → a new (e.g. model-written) title fades in */}
        <span key={chat.title} className="truncate animate-fade-in">
          {chat.title === 'New chat' || !chat.title ? 'Yeni sohbet' : chat.title}
        </span>
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation()
          setMenuOpen((v) => !v)
        }}
        className={`icon-btn h-6 w-6 shrink-0 ${menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
        title="Seçenekler"
      >
        <MoreHorizontal size={15} />
      </button>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={closeMenu} />
          <div className="popover absolute right-1 top-9 z-20 w-44 overflow-hidden py-1 origin-top-right animate-pop-in">
            <MenuItem
              icon={chat.pinned ? <PinOff size={14} /> : <Pin size={14} />}
              label={chat.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
              onClick={() => {
                togglePin(chat.id)
                closeMenu()
              }}
            />
            <MenuItem
              icon={<Pencil size={14} />}
              label="Yeniden adlandır"
              onClick={() => {
                setTitle(chat.title)
                setRenaming(true)
                closeMenu()
              }}
            />
            <MenuItem
              icon={<Trash2 size={14} />}
              label={confirmDelete ? 'Emin misin? Sil' : 'Sil'}
              danger
              onClick={() => {
                if (!confirmDelete) return setConfirmDelete(true)
                deleteChat(chat.id)
                closeMenu()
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
        danger
          ? 'text-red-600 hover:text-red-500 dark:text-red-400 dark:hover:text-red-300'
          : 'text-content-secondary hover:text-content-primary'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}
