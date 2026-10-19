import { Router } from 'express'
import { Collections, Documents, Settings } from '../database/repositories.js'
import { extractPdfPages, ExtractError } from '../documents/extract.js'
import { enqueue } from '../documents/ingest.js'
import { searchCollection, invalidate } from '../documents/search.js'

const router = Router()

export const DEFAULT_EMBED_MODEL = 'embeddinggemma'
const MAX_TEXT_CHARS = 5_000_000

router.get('/', (req, res) => res.json(Collections.list()))

router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim()
  if (!name) return res.status(400).json({ error: 'Koleksiyon adı gerekli.' })
  const embedModel =
    String(req.body?.embedModel || '').trim() || Settings.get('embedModel') || DEFAULT_EMBED_MODEL
  Settings.set('embedModel', embedModel) // remember the choice for the next collection
  res.status(201).json(
    Collections.create({ name, description: req.body?.description?.trim() || null, embedModel }),
  )
})

router.patch('/:id', (req, res) => {
  if (!Collections.get(req.params.id)) return res.status(404).json({ error: 'Koleksiyon bulunamadı.' })
  res.json(Collections.update(req.params.id, req.body || {}))
})

router.delete('/:id', (req, res) => {
  Collections.remove(req.params.id)
  invalidate(req.params.id)
  res.status(204).end()
})

router.get('/:id/documents', (req, res) => {
  res.json(Documents.listByCollection(req.params.id))
})

/**
 * POST /api/collections/:id/documents
 * body: { name, mime, data (base64, for PDFs) } or { name, content (plain text) }
 * Returns the document right away; indexing continues in the background.
 */
router.post('/:id/documents', async (req, res, next) => {
  const collection = Collections.get(req.params.id)
  if (!collection) return res.status(404).json({ error: 'Koleksiyon bulunamadı.' })
  const { name = 'belge', mime = '', data, content } = req.body || {}

  try {
    let pages
    let kind
    let size
    if (typeof data === 'string' && (mime === 'application/pdf' || /\.pdf$/i.test(name))) {
      const buffer = Buffer.from(data.replace(/^data:[^;]+;base64,/, ''), 'base64')
      pages = (await extractPdfPages(buffer)).pages
      kind = 'pdf'
      size = buffer.length
    } else if (typeof content === 'string') {
      if (!content.trim()) return res.status(422).json({ error: 'Dosya boş.' })
      if (content.length > MAX_TEXT_CHARS) return res.status(413).json({ error: 'Dosya çok büyük.' })
      pages = [content]
      kind = 'text'
      size = Buffer.byteLength(content)
    } else {
      return res.status(415).json({ error: 'Desteklenmeyen dosya türü.' })
    }

    const doc = Documents.create({
      collectionId: collection.id,
      name,
      kind,
      size,
      pages: kind === 'pdf' ? pages.length : null,
      chars: pages.reduce((n, p) => n + p.length, 0),
    })
    enqueue({ documentId: doc.id, collectionId: collection.id, pages, paged: kind === 'pdf' })
    res.status(202).json(doc)
  } catch (err) {
    if (err instanceof ExtractError) return res.status(err.status).json({ error: err.message })
    next(err)
  }
})

router.delete('/:id/documents/:docId', (req, res) => {
  const doc = Documents.get(req.params.docId)
  if (doc && doc.collection_id === req.params.id) {
    Documents.remove(doc.id)
    invalidate(doc.collection_id)
  }
  res.status(204).end()
})

// Try a query against a collection (used by the library's search box).
router.post('/:id/search', async (req, res, next) => {
  try {
    res.json(await searchCollection(req.params.id, String(req.body?.query || ''), { k: 8, minScore: 0 }))
  } catch (err) {
    next(err)
  }
})

export default router
