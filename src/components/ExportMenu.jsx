import { useEffect, useRef, useState } from 'react'
import { FileDown, FileText, FileType, Hash, Loader2 } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { api } from '../services/api.js'

const FORMATS = [
  { id: 'pdf', label: 'PDF', icon: FileText },
  { id: 'docx', label: 'Word (.docx)', icon: FileType },
  { id: 'md', label: 'Markdown', icon: Hash },
]

// "Save this answer as a document" — written to ~/Downloads and shown in Finder.
export default function ExportMenu({ messageId }) {
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false)
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  const run = async (format) => {
    setBusy(format)
    try {
      const { name } = await api.exportMessage(messageId, format)
      toast(`İndirilenler’e kaydedildi: ${name}`)
      setOpen(false)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Belge olarak kaydet"
        className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.6875rem] transition-colors hover:bg-surface-3 hover:text-content-primary ${
          open ? 'bg-surface-3 text-content-primary' : 'text-content-tertiary'
        }`}
      >
        <FileDown size={14} />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-20 mb-1 w-44 rounded-lg border border-border bg-surface-2 p-1 shadow-lg animate-pop-in">
          <div className="px-2 pb-1 pt-0.5 text-[0.6875rem] text-content-tertiary">Belge olarak kaydet</div>
          {FORMATS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => run(id)}
              disabled={Boolean(busy)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-content-secondary hover:bg-surface-3 hover:text-content-primary"
            >
              {busy === id ? <Loader2 size={13} className="animate-spin" /> : <Icon size={13} />}
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
