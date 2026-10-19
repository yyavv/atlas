import { Collections, Documents, Chunks } from '../database/repositories.js'
import { chunkPages } from './chunk.js'
import { embedTexts, toBlob } from './embed.js'
import { invalidate } from './search.js'

// Documents are indexed one at a time in the background so uploads return
// immediately; the UI polls the document's status/progress.

const queue = []
let running = false

export function enqueue(job) {
  queue.push(job)
  if (!running) drain()
}

async function drain() {
  running = true
  while (queue.length) {
    const job = queue.shift()
    try {
      await indexDocument(job)
    } catch (err) {
      try {
        Documents.setStatus(job.documentId, 'error', { error: err.message || 'İndeksleme başarısız.' })
      } catch {
        /* database locked meanwhile */
      }
    }
  }
  running = false
}

async function indexDocument({ documentId, collectionId, pages, paged }) {
  const collection = Collections.get(collectionId)
  if (!collection || !Documents.get(documentId)) return // deleted while queued

  Documents.setStatus(documentId, 'processing', { progress: 0 })
  const chunks = chunkPages(pages, { paged })
  if (chunks.length === 0) throw new Error('Belgede indekslenecek metin yok.')

  let lastWrite = 0
  const vectors = await embedTexts(collection.embed_model, chunks.map((c) => c.text), 'document', (done, total) => {
    if (Date.now() - lastWrite > 400) {
      lastWrite = Date.now()
      Documents.setStatus(documentId, 'processing', { progress: done / total })
    }
  })

  if (!Documents.get(documentId)) return // deleted while embedding
  Chunks.insertMany(
    documentId,
    chunks.map((c, i) => ({ ...c, embedding: toBlob(vectors[i]) })),
  )
  Documents.setStatus(documentId, 'ready', { progress: 1, chunkCount: chunks.length })
  invalidate(collectionId)
}
