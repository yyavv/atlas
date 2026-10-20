import { useState } from 'react'
import { FileText, X } from 'lucide-react'
import { imageSrc } from '../utils/files.js'
import { formatBytes, formatTokens } from '../utils/format.js'

// ~4 characters per token is a fair rule of thumb for mixed text.
const estimateTokens = (text = '') => Math.round(text.length / 4)

// Thumbnails + file chips, used both in the composer (removable) and in sent messages.
export default function Attachments({ items, onRemove, align = 'start' }) {
  const [preview, setPreview] = useState(null)
  if (!items?.length) return null

  return (
    <>
      <div className={`flex flex-wrap gap-2 ${align === 'end' ? 'justify-end' : ''}`}>
        {items.map((a, i) =>
          a.type === 'image' ? (
            <div key={i} className="group/att relative animate-pop-in">
              <button
                onClick={() => setPreview(a)}
                className="block h-16 w-16 overflow-hidden rounded-lg border border-border bg-surface-2"
                title={a.name}
              >
                <img src={imageSrc(a)} alt={a.name} className="h-full w-full object-cover transition-transform duration-300 hover:scale-110" />
              </button>
              {onRemove && <RemoveButton onClick={() => onRemove(i)} />}
            </div>
          ) : (
            <div
              key={i}
              className="group/att relative flex h-16 max-w-[14rem] animate-pop-in items-center gap-2.5 rounded-lg border border-border bg-surface-2 py-2 pl-2.5 pr-3"
              title={a.name}
            >
              <div
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-md ${
                  a.kind === 'pdf' ? 'bg-red-500/15 text-red-500' : 'bg-accent/15 text-accent'
                }`}
              >
                <FileText size={17} />
              </div>
              <div className="min-w-0 text-left">
                <div className="truncate text-sm text-content-primary">{a.name}</div>
                <div className="text-[0.6875rem] text-content-tertiary">
                  {a.kind === 'pdf'
                    ? `PDF · ${a.pages} sayfa · ~${formatTokens(estimateTokens(a.content))} token`
                    : `${formatBytes(new Blob([a.content || '']).size)} · ${(a.content || '').split('\n').length} satır`}
                </div>
              </div>
              {onRemove && <RemoveButton onClick={() => onRemove(i)} />}
            </div>
          ),
        )}
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-6 animate-fade-in-fast"
          onClick={() => setPreview(null)}
        >
          <img
            src={imageSrc(preview)}
            alt={preview.name}
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl animate-scale-in"
          />
        </div>
      )}
    </>
  )
}

function RemoveButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      title="Kaldır"
      className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border border-border-strong bg-surface-1 text-content-secondary opacity-0 shadow transition-opacity hover:text-content-primary group-hover/att:opacity-100"
    >
      <X size={11} />
    </button>
  )
}
