import { useEffect, useRef, useState } from 'react'
import { Library, Check, Settings2 } from 'lucide-react'
import { useStore } from '../store/useStore.js'

// Library button in the composer: link this chat to a knowledge-base collection.
export default function CollectionPicker() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const collections = useStore((s) => s.collections)
  const activeChat = useStore((s) => s.activeChat)
  const draftCollectionId = useStore((s) => s.draftCollectionId)
  const setChatCollection = useStore((s) => s.setChatCollection)
  const openLibrary = useStore((s) => s.openLibrary)

  const currentId = activeChat ? activeChat.collection_id : draftCollectionId
  const current = collections.find((c) => c.id === currentId)

  useEffect(() => {
    if (!open) return
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const choose = (id) => {
    setChatCollection(id)
    setOpen(false)
  }

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => (collections.length ? setOpen((v) => !v) : openLibrary())}
        title={current ? `Belgeler: ${current.name}` : 'Belgelerle sohbet (Bilgi Bankası)'}
        className={`btn h-8 gap-1.5 rounded-lg px-2 ${
          current
            ? 'bg-accent/15 text-accent hover:bg-accent/25'
            : 'text-content-tertiary hover:bg-surface-3 hover:text-content-primary'
        }`}
      >
        <Library size={16} />
        {current && <span className="hidden max-w-[8rem] truncate text-xs md:inline">{current.name}</span>}
      </button>

      {open && (
        <div className="popover absolute bottom-11 left-0 z-30 w-64 origin-bottom-left overflow-hidden py-1 animate-pop-in">
          <div className="px-3 pb-1 pt-1.5 text-[0.6875rem] font-medium uppercase tracking-wide text-content-tertiary">
            Bu sohbette kullanılacak belgeler
          </div>
          <Item label="Belge kullanma" selected={!current} onClick={() => choose(null)} />
          {collections.map((c) => (
            <Item
              key={c.id}
              label={c.name}
              sub={`${c.document_count} belge`}
              selected={c.id === currentId}
              onClick={() => choose(c.id)}
            />
          ))}
          <div className="mt-1 border-t border-border pt-1">
            <button
              onClick={() => {
                setOpen(false)
                openLibrary()
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-sm text-content-secondary hover:bg-surface-3 hover:text-content-primary"
            >
              <Settings2 size={14} /> Bilgi Bankasını yönet…
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Item({ label, sub, selected, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-surface-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-content-primary">{label}</span>
        {sub && <span className="block text-[0.6875rem] text-content-tertiary">{sub}</span>}
      </span>
      {selected && <Check size={14} className="shrink-0 text-accent" />}
    </button>
  )
}
