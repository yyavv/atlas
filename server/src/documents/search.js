import { Collections, Chunks } from '../database/repositories.js'
import { embedTexts, fromBlob } from './embed.js'

// Brute-force vector search. A personal knowledge base has thousands, not
// millions, of chunks, so scanning them all is fast and needs no index.
// Decoded vectors are cached per collection until it changes or the app locks.

const cache = new Map() // collectionId -> [{ id, documentId, name, page, text, vec }]

export function invalidate(collectionId) {
  if (collectionId) cache.delete(collectionId)
  else cache.clear()
}

function load(collectionId) {
  if (!cache.has(collectionId)) {
    cache.set(
      collectionId,
      Chunks.forCollection(collectionId).map((c) => ({
        id: c.id,
        documentId: c.document_id,
        name: c.document_name,
        page: c.page,
        idx: c.idx,
        text: c.text,
        vec: fromBlob(c.embedding),
      })),
    )
  }
  return cache.get(collectionId)
}

/**
 * @returns {Promise<{ documentId, name, page, text, score }[]>} best matches first
 */
// Similarity scores vary a lot between embedding models (embeddinggemma rarely
// goes above ~0.6), so keep matches relative to the best one rather than
// using a fixed cut-off; the floor only drops clearly unrelated text.
export async function searchCollection(collectionId, query, { k = 6, minScore = 0.08, relative = 0.55 } = {}) {
  const collection = Collections.get(collectionId)
  if (!collection) return []
  const items = load(collectionId)
  if (items.length === 0 || !query.trim()) return []

  const [q] = await embedTexts(collection.embed_model, [query], 'query')
  const scored = items.map((it) => {
    let dot = 0
    const v = it.vec
    for (let i = 0; i < v.length; i++) dot += v[i] * q[i]
    return { it, score: dot }
  })
  scored.sort((a, b) => b.score - a.score)
  const cutoff = Math.max(minScore, (scored[0]?.score || 0) * relative)
  return scored
    .filter((s) => s.score >= cutoff)
    .slice(0, k)
    .map(({ it, score }) => ({
      documentId: it.documentId,
      name: it.name,
      page: it.page,
      text: it.text,
      score: +score.toFixed(3),
    }))
}

/** Context block appended to the system prompt, numbered like the sources. */
export function buildContext(results) {
  const blocks = results.map(
    (r, i) => `[${i + 1}] ${r.name}${r.page ? ` — sayfa ${r.page}` : ''}\n${r.text}`,
  )
  return [
    "The following excerpts come from the user's own documents and were selected as relevant to their latest message.",
    'Base your answer on them. Cite the excerpts you use inline with their numbers, like [1] or [2][3].',
    "If the excerpts don't contain the answer, say so plainly instead of guessing.",
    "Answer in the user's language.",
    '',
    '<documents>',
    blocks.join('\n\n'),
    '</documents>',
  ].join('\n')
}
