import { useEffect, useRef, useState } from 'react'
import {
  X,
  Plus,
  Library,
  FileText,
  Trash2,
  Upload,
  Search,
  Loader2,
  Check,
  AlertTriangle,
  Download,
  Pencil,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { api } from '../services/api.js'
import { readForLibrary } from '../utils/files.js'
import { formatBytes, formatRelativeTime } from '../utils/format.js'
import { Modal } from './ui.jsx'

const RECOMMENDED_EMBED = 'embeddinggemma'

export default function LibraryModal() {
  const close = useStore((s) => s.closeLibrary)
  const collections = useStore((s) => s.collections)
  const loadCollections = useStore((s) => s.loadCollections)
  const [selectedId, setSelectedId] = useState(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    loadCollections()
  }, [loadCollections])

  // Keep a valid selection as collections come and go.
  useEffect(() => {
    if (creating) return
    if (!collections.some((c) => c.id === selectedId)) setSelectedId(collections[0]?.id || null)
  }, [collections, selectedId, creating])

  const selected = collections.find((c) => c.id === selectedId)
  const showCreate = creating || collections.length === 0

  return (
    <Modal onClose={close} className="flex h-[660px] max-h-[90vh] w-full max-w-4xl">
      {/* Collections */}
      <div className="flex w-60 shrink-0 flex-col border-r border-border bg-surface-0/40">
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Library size={16} className="text-accent" /> Bilgi Bankası
          </div>
          <button className="icon-btn h-7 w-7" onClick={() => setCreating(true)} title="Yeni koleksiyon">
            <Plus size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {collections.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setCreating(false)
                setSelectedId(c.id)
              }}
              className={`relative mb-0.5 flex w-full flex-col rounded-md px-3 py-2 text-left transition-colors ${
                c.id === selectedId && !showCreate
                  ? 'bg-surface-3 text-content-primary'
                  : 'text-content-secondary hover:bg-surface-2 hover:text-content-primary'
              }`}
            >
              <span className="truncate text-sm">{c.name}</span>
              <span className="flex items-center gap-1.5 text-[0.6875rem] text-content-tertiary">
                {c.processing_count > 0 && <Loader2 size={10} className="animate-spin text-accent" />}
                {c.document_count} belge · {c.chunk_count} parça
              </span>
            </button>
          ))}
        </div>
        <p className="border-t border-border px-4 py-3 text-[0.6875rem] leading-relaxed text-content-tertiary">
          Belgeler yerelde indekslenir ve bilgisayarınızdan çıkmaz. Bir sohbete koleksiyon bağlamak için mesaj
          kutusundaki kitaplık düğmesini kullanın.
        </p>
      </div>

      {/* Detail */}
      <div className="relative min-w-0 flex-1 overflow-y-auto">
        <button onClick={close} className="icon-btn absolute right-3 top-3 z-10 h-8 w-8" title="Kapat">
          <X size={18} />
        </button>
        <div key={showCreate ? 'new' : selectedId} className="p-6 animate-fade-in">
          {showCreate ? (
            <NewCollection
              onCreated={(c) => {
                setCreating(false)
                setSelectedId(c.id)
              }}
              onCancel={collections.length ? () => setCreating(false) : null}
            />
          ) : (
            selected && <CollectionDetail collection={selected} />
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------- new collection ------------------------- */

function NewCollection({ onCreated, onCancel }) {
  const embedModels = useStore((s) => s.catalog.embedModels || [])
  const loadCollections = useStore((s) => s.loadCollections)
  const toast = useStore((s) => s.toast)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [embedModel, setEmbedModel] = useState('')
  const [busy, setBusy] = useState(false)

  const preferred =
    embedModels.find((m) => m.id.startsWith(RECOMMENDED_EMBED))?.id || embedModels[0]?.id || ''
  const model = embedModel || preferred

  const create = async (e) => {
    e.preventDefault()
    if (!name.trim() || !model || busy) return
    setBusy(true)
    try {
      const c = await api.createCollection({ name: name.trim(), description, embedModel: model })
      await loadCollections()
      onCreated(c)
    } catch (err) {
      toast(err.message, 'error')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={create} className="mx-auto max-w-md space-y-4 pt-6">
      <div className="text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-accent/15 text-accent">
          <Library size={22} />
        </div>
        <h2 className="text-lg font-semibold">Yeni koleksiyon</h2>
        <p className="mt-1 text-sm text-content-tertiary">
          İlgili belgeleri bir arada toplayın (ör. “Tez kaynakları”, “Şirket dokümanları”). Sohbet ederken model
          bu belgelerden alıntı yaparak cevap verir.
        </p>
      </div>

      {embedModels.length === 0 ? (
        <EmbedModelSetup />
      ) : (
        <>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Koleksiyon adı"
            className="input"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Açıklama (isteğe bağlı)"
            rows={2}
            className="input resize-none"
          />
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-content-secondary">Embedding modeli</span>
            <select value={model} onChange={(e) => setEmbedModel(e.target.value)} className="input">
              {embedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} · {formatBytes(m.size)}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[0.6875rem] text-content-tertiary">
              Belgeleri anlamına göre aramak için kullanılır. Koleksiyon oluşturulduktan sonra değiştirilemez.
            </span>
          </label>
          <div className="flex justify-end gap-2">
            {onCancel && (
              <button type="button" className="btn-ghost px-3 py-2" onClick={onCancel}>
                Vazgeç
              </button>
            )}
            <button type="submit" className="btn-accent px-4 py-2" disabled={!name.trim() || busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : 'Oluştur'}
            </button>
          </div>
        </>
      )}
    </form>
  )
}

// Shown when Ollama has no embedding model yet: one-click download.
function EmbedModelSetup() {
  const refreshCatalog = useStore((s) => s.refreshCatalog)
  const toast = useStore((s) => s.toast)
  const [progress, setProgress] = useState(null)

  const pull = async () => {
    setProgress({ status: 'Başlatılıyor…' })
    try {
      await api.ollamaPull(RECOMMENDED_EMBED, { onProgress: (p) => setProgress(p) })
      toast(`${RECOMMENDED_EMBED} indirildi`)
      await refreshCatalog()
    } catch (err) {
      toast(`İndirme başarısız: ${err.message}`, 'error')
    } finally {
      setProgress(null)
    }
  }

  const pct = progress?.total ? Math.round(((progress.completed || 0) / progress.total) * 100) : null

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
      <div className="mb-1 flex items-center gap-2 font-medium text-content-primary">
        <AlertTriangle size={15} className="text-amber-500" /> Embedding modeli gerekli
      </div>
      <p className="text-content-secondary">
        Belgeleri aranabilir hale getirmek için Ollama’da bir embedding modeli olmalı. Önerilen:{' '}
        <code>{RECOMMENDED_EMBED}</code> (~620 MB, Türkçe dahil çok dilli).
      </p>
      {progress ? (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className={`progress-stripes h-full rounded-full bg-accent transition-[width] duration-300 ${pct === null ? 'w-1/3' : ''}`}
              style={pct !== null ? { width: `${pct}%` } : undefined}
            />
          </div>
          <div className="mt-1 text-[0.6875rem] text-content-tertiary">
            {progress.status}
            {pct !== null && ` · %${pct}`}
          </div>
        </div>
      ) : (
        <button type="button" className="btn-accent mt-3 px-3 py-1.5" onClick={pull}>
          <Download size={14} /> {RECOMMENDED_EMBED} indir
        </button>
      )}
    </div>
  )
}

/* ------------------------ collection detail ----------------------- */

function CollectionDetail({ collection }) {
  const loadCollections = useStore((s) => s.loadCollections)
  const toast = useStore((s) => s.toast)
  const [docs, setDocs] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(collection.name)
  const fileRef = useRef(null)

  const reload = async () => {
    try {
      setDocs(await api.listDocuments(collection.id))
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    setDocs(null)
    reload()
  }, [collection.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Poll while documents are being indexed.
  const busy = docs?.some((d) => d.status === 'pending' || d.status === 'processing')
  useEffect(() => {
    if (!busy) return
    const t = setInterval(reload, 900)
    return () => {
      clearInterval(t)
      loadCollections()
    }
  }, [busy]) // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (files) => {
    const list = Array.from(files || [])
    if (!list.length) return
    setUploading((n) => n + list.length)
    for (const file of list) {
      try {
        const payload = await readForLibrary(file)
        await api.uploadDocument(collection.id, payload)
      } catch (err) {
        toast(err.message.startsWith(file.name) ? err.message : `${file.name}: ${err.message}`, 'error')
      } finally {
        setUploading((n) => n - 1)
        reload()
      }
    }
    loadCollections()
  }

  const removeDoc = async (doc) => {
    setDocs((d) => d.filter((x) => x.id !== doc.id))
    await api.deleteDocument(collection.id, doc.id).catch(() => {})
    loadCollections()
  }

  const removeCollection = async () => {
    if (!confirmDelete) return setConfirmDelete(true)
    await api.deleteCollection(collection.id)
    toast(`“${collection.name}” silindi`)
    loadCollections()
  }

  const saveName = async () => {
    setRenaming(false)
    if (name.trim() && name.trim() !== collection.name) {
      await api.updateCollection(collection.id, { name: name.trim() })
      loadCollections()
    } else setName(collection.name)
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pr-10">
        {renaming ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => e.key === 'Enter' && saveName()}
            className="input text-lg font-semibold"
          />
        ) : (
          <h2 className="group flex items-center gap-2 text-lg font-semibold">
            {collection.name}
            <button
              className="icon-btn h-6 w-6 opacity-0 group-hover:opacity-100"
              onClick={() => setRenaming(true)}
              title="Yeniden adlandır"
            >
              <Pencil size={13} />
            </button>
          </h2>
        )}
        {collection.description && <p className="mt-0.5 text-sm text-content-secondary">{collection.description}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.6875rem] text-content-tertiary">
          <span className="badge bg-surface-3">{collection.embed_model}</span>
          <span>
            {collection.document_count} belge · {collection.chunk_count} parça
          </span>
          <button
            onClick={removeCollection}
            onMouseLeave={() => setConfirmDelete(false)}
            className={`ml-auto flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
              confirmDelete
                ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                : 'hover:bg-surface-3 hover:text-red-500'
            }`}
          >
            <Trash2 size={12} /> {confirmDelete ? 'Emin misin? Koleksiyonu sil' : 'Koleksiyonu sil'}
          </button>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setDragging(false)
          upload(e.dataTransfer.files)
        }}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragging ? 'border-accent bg-accent/10' : 'border-border-strong hover:border-accent/60 hover:bg-surface-2'
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            upload(e.target.files)
            e.target.value = ''
          }}
        />
        {uploading > 0 ? (
          <Loader2 size={22} className="animate-spin text-accent" />
        ) : (
          <Upload size={22} className={`text-accent ${dragging ? 'animate-bounce' : ''}`} />
        )}
        <span className="text-sm font-medium text-content-primary">
          {uploading > 0 ? `${uploading} dosya yükleniyor…` : 'Belge ekle'}
        </span>
        <span className="text-xs text-content-tertiary">PDF, Markdown, metin veya kod dosyalarını sürükleyin ya da tıklayın</span>
      </div>

      {/* Documents */}
      {docs === null ? (
        <p className="text-sm text-content-tertiary">Yükleniyor…</p>
      ) : docs.length === 0 ? (
        <p className="text-center text-sm text-content-tertiary">Henüz belge yok.</p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {docs.map((d) => (
            <DocumentRow key={d.id} doc={d} onDelete={() => removeDoc(d)} />
          ))}
        </div>
      )}

      {docs?.some((d) => d.status === 'ready') && <SearchBox collectionId={collection.id} />}
    </div>
  )
}

function DocumentRow({ doc, onDelete }) {
  const pending = doc.status === 'pending' || doc.status === 'processing'
  const meta = [
    doc.pages ? `${doc.pages} sayfa` : null,
    formatBytes(doc.size),
    doc.status === 'ready' ? `${doc.chunk_count} parça` : null,
    formatRelativeTime(doc.created_at),
  ].filter(Boolean)

  return (
    <div className="group flex items-center gap-3 bg-surface-2 px-3.5 py-2.5 animate-fade-in">
      <div
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${
          doc.kind === 'pdf' ? 'bg-red-500/15 text-red-500' : 'bg-accent/15 text-accent'
        }`}
      >
        <FileText size={15} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-content-primary">{doc.name}</div>
        {pending ? (
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
              <div
                className="progress-stripes h-full rounded-full bg-accent transition-[width] duration-500"
                style={{ width: `${Math.max(6, Math.round((doc.progress || 0) * 100))}%` }}
              />
            </div>
            <span className="text-[0.6875rem] text-content-tertiary">
              {doc.status === 'pending' ? 'Sırada' : `İndeksleniyor %${Math.round((doc.progress || 0) * 100)}`}
            </span>
          </div>
        ) : doc.status === 'error' ? (
          <div className="truncate text-[0.6875rem] text-red-600 dark:text-red-400" title={doc.error}>
            {doc.error}
          </div>
        ) : (
          <div className="truncate text-[0.6875rem] text-content-tertiary">{meta.join(' · ')}</div>
        )}
      </div>
      {doc.status === 'ready' && <Check size={15} className="shrink-0 text-emerald-500 animate-pop" />}
      <button
        className="icon-btn h-7 w-7 shrink-0 opacity-0 group-hover:opacity-100"
        onClick={onDelete}
        title="Belgeyi sil"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}

// Try out retrieval: shows which passages a question would pull in.
function SearchBox({ collectionId }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false)
  const toast = useStore((s) => s.toast)

  const search = async (e) => {
    e.preventDefault()
    if (!query.trim()) return
    setBusy(true)
    try {
      setResults(await api.searchCollection(collectionId, query))
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const best = results?.[0]?.score || 1

  return (
    <div>
      <div className="mb-2 text-sm font-medium">Aramayı dene</div>
      <form onSubmit={search} className="flex gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 focus-within:border-border-strong">
          <Search size={14} className="shrink-0 text-content-tertiary" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Bir soru yazın — hangi parçaların bulunacağını görün"
            className="w-full bg-transparent py-2 text-sm focus:outline-none"
          />
        </div>
        <button className="btn-ghost border border-border px-3" disabled={busy || !query.trim()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : 'Ara'}
        </button>
      </form>
      {results && (
        <div className="mt-3 space-y-2">
          {results.length === 0 && <p className="text-sm text-content-tertiary">Sonuç yok.</p>}
          {results.map((r, i) => (
            <div
              key={i}
              className="rounded-lg border border-border bg-surface-2 p-3 animate-rise-in"
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <div className="mb-1 flex items-center gap-2 text-[0.6875rem] text-content-tertiary">
                <span className="font-medium text-content-secondary">{r.name}</span>
                {r.page && <span>· sayfa {r.page}</span>}
                <div className="ml-auto flex items-center gap-1.5">
                  <div className="h-1 w-16 overflow-hidden rounded-full bg-surface-3">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(r.score / best) * 100}%` }} />
                  </div>
                  <span className="tabular-nums">{r.score.toFixed(2)}</span>
                </div>
              </div>
              <p className="line-clamp-3 text-xs leading-relaxed text-content-secondary">{r.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
