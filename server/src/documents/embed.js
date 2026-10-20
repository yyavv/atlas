import { ollamaFetch } from '../providers/ollamaClient.js'

// Embeddings via Ollama's /api/embed. Vectors are L2-normalised so cosine
// similarity is a plain dot product.

const BATCH = 32

// Some embedding models are trained with task prefixes and do noticeably
// better when queries and documents are marked.
function withPrefix(model, text, kind) {
  const m = model.toLowerCase()
  if (m.includes('embeddinggemma')) {
    return kind === 'query' ? `task: search result | query: ${text}` : `title: none | text: ${text}`
  }
  if (m.includes('nomic-embed')) {
    return kind === 'query' ? `search_query: ${text}` : `search_document: ${text}`
  }
  if (m.includes('mxbai-embed')) {
    return kind === 'query' ? `Represent this sentence for searching relevant passages: ${text}` : text
  }
  return text
}

function normalize(values) {
  const v = Float32Array.from(values)
  let norm = 0
  for (let i = 0; i < v.length; i++) norm += v[i] * v[i]
  norm = Math.sqrt(norm) || 1
  for (let i = 0; i < v.length; i++) v[i] /= norm
  return v
}

/**
 * @param {string} model     Ollama embedding model
 * @param {string[]} texts
 * @param {'document'|'query'} kind
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<Float32Array[]>}
 */
export async function embedTexts(model, texts, kind = 'document', onProgress) {
  const out = []
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH).map((t) => withPrefix(model, t, kind))
    const res = await ollamaFetch('/api/embed', {
      method: 'POST',
      body: { model, input: batch, truncate: true },
      timeoutMs: 120000,
    })
    const data = await res.json()
    for (const e of data.embeddings || []) out.push(normalize(e))
    onProgress?.(Math.min(i + BATCH, texts.length), texts.length)
  }
  if (out.length !== texts.length) throw new Error('Embedding sayısı beklenenden farklı.')
  return out
}

export const toBlob = (vec) => Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength)

export const fromBlob = (buf) =>
  new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
