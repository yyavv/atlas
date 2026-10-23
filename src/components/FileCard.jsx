import { createContext, useContext, useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { api } from '../services/api.js'
import { formatBytes } from '../utils/format.js'
import { safeName, extOf, KIND_LABELS } from '../utils/fileBlocks.js'

/** The answer's rendered files + whether it's still being written. */
export const FilesContext = createContext({ files: null, streaming: false })

const ICONS = { pdf: FileText, docx: FileText, md: FileText, txt: FileText, xlsx: FileSpreadsheet, csv: FileSpreadsheet, tsv: FileSpreadsheet }
const TINTS = {
  pdf: 'bg-red-500/15 text-red-600 dark:text-red-400',
  docx: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  xlsx: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  csv: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
}

// A ```file:name.ext block in an answer, shown as a download card.
export default function FileCard({ name: rawName, content }) {
  const { files, streaming } = useContext(FilesContext)
  const toast = useStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null)

  const name = safeName(rawName)
  const ext = extOf(name)
  const file = files?.find((f) => f.name === name)
  const Icon = ICONS[ext] || FileCode
  const lines = content.split('\n').length

  const save = async (openIt) => {
    if (!file?.id || busy) return
    setBusy(openIt ? 'open' : 'save')
    try {
      const { name: saved } = await api.saveFile(file.id, openIt)
      toast(openIt ? `${saved} açılıyor` : `İndirilenler’e kaydedildi: ${saved}`)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-border bg-surface-1 animate-pop-in">
      <div className="flex items-center gap-3 p-3">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${TINTS[ext] || 'bg-accent/15 text-accent'}`}>
          {streaming && !file ? <Loader2 size={18} className="animate-spin" /> : <Icon size={19} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-content-primary">{name}</div>
          <div className="truncate text-xs text-content-tertiary">
            {file?.error ? (
              <span className="flex items-center gap-1 text-red-600 dark:text-red-400">
                <AlertTriangle size={12} /> {file.error}
              </span>
            ) : file ? (
              `${KIND_LABELS[ext] || ext.toUpperCase()} · ${formatBytes(file.size)}`
            ) : streaming ? (
              `Yazılıyor… ${lines} satır`
            ) : (
              'Dosya oluşturulmadı (dosya oluşturma kapalı olabilir)'
            )}
          </div>
        </div>
        {file?.id && (
          <div className="flex shrink-0 items-center gap-1">
            <button className="btn-ghost h-8 px-2.5 text-xs" onClick={() => save(true)} title="Varsayılan uygulamayla aç">
              {busy === 'open' ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />} Aç
            </button>
            <button
              className="btn-accent h-8 px-2.5 text-xs"
              onClick={() => save(false)}
              title="İndirilenler klasörüne kaydet ve Finder’da göster"
            >
              {busy === 'save' ? <Loader2 size={13} className="animate-spin" /> : <FolderOpen size={13} />} Kaydet
            </button>
          </div>
        )}
      </div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 border-t border-border px-3 py-1.5 text-[0.6875rem] text-content-tertiary transition-colors hover:bg-surface-2 hover:text-content-primary"
      >
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        {open ? 'İçeriği gizle' : 'İçeriği göster'}
      </button>
      {open && (
        <pre className="max-h-80 overflow-auto border-t border-border bg-code p-3.5 font-mono text-[0.8em] leading-relaxed text-content-secondary animate-fade-in">
          {content}
        </pre>
      )}
    </div>
  )
}
