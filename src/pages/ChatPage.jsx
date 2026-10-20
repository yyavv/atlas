import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import TopBar from '../components/TopBar.jsx'
import MessageList from '../components/MessageList.jsx'
import Composer from '../components/Composer.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function ChatPage() {
  const messages = useStore((s) => s.messages)
  const error = useStore((s) => s.error)
  const clearError = useStore((s) => s.clearError)
  const addFiles = useStore((s) => s.addFiles)
  const [dragging, setDragging] = useState(false)
  const depth = useRef(0)
  const hasConversation = messages.length > 0

  const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files')

  return (
    <div
      className="relative flex h-full flex-col"
      onDragEnter={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current += 1
        setDragging(true)
      }}
      onDragOver={(e) => hasFiles(e) && e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setDragging(false)
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        depth.current = 0
        setDragging(false)
        addFiles(e.dataTransfer.files)
      }}
    >
      <TopBar />

      {error && (
        <div className="mx-auto mt-3 w-full max-w-chat px-4">
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            <span className="min-w-0 flex-1">{error}</span>
            <button className="icon-btn h-5 w-5 shrink-0" onClick={clearError} title="Kapat">
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {hasConversation ? <MessageList /> : <EmptyState />}

      <Composer />

      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-accent/60 bg-surface-0/80 backdrop-blur-sm animate-fade-in-fast">
          <div className="flex flex-col items-center gap-2 text-content-secondary">
            <ImagePlus size={28} className="text-accent animate-bounce" />
            <span className="text-sm font-medium">Dosyaları buraya bırakın</span>
            <span className="text-xs text-content-tertiary">Görseller, PDF ve metin/kod dosyaları</span>
          </div>
        </div>
      )}
    </div>
  )
}
