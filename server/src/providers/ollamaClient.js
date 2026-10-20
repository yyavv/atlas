import { Settings } from '../database/repositories.js'

// Thin client for the local Ollama HTTP API (https://github.com/ollama/ollama/blob/main/docs/api.md).
// The base URL comes from Settings → Ollama, then OLLAMA_HOST, then the default.

export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434'

export function ollamaBaseUrl() {
  const saved = Settings.get('ollamaUrl')
  let url =
    (typeof saved === 'string' && saved.trim()) || process.env.OLLAMA_HOST || DEFAULT_OLLAMA_URL
  url = url.trim()
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`
  // OLLAMA_HOST is often a bind address like 0.0.0.0 — connect via loopback.
  url = url.replace('://0.0.0.0', '://127.0.0.1')
  return url.replace(/\/+$/, '')
}

function combineSignals(signal, timeoutMs) {
  const signals = []
  if (signal) signals.push(signal)
  if (timeoutMs) signals.push(AbortSignal.timeout(timeoutMs))
  if (signals.length === 0) return undefined
  return signals.length === 1 ? signals[0] : AbortSignal.any(signals)
}

export async function ollamaFetch(path, { method = 'GET', body, signal, timeoutMs } = {}) {
  const url = ollamaBaseUrl() + path
  let res
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: combineSignals(signal, timeoutMs),
    })
  } catch (err) {
    if (err.name === 'AbortError' && signal?.aborted) throw err
    const e = new Error(`Ollama'ya bağlanılamadı (${ollamaBaseUrl()})`)
    e.code = 'OLLAMA_OFFLINE'
    e.provider = 'ollama'
    e.cause = err
    throw e
  }
  if (!res.ok) {
    let message = res.statusText
    try {
      const data = await res.json()
      message = data.error || message
    } catch {
      /* non-JSON error body */
    }
    const e = new Error(message)
    e.status = res.status
    e.provider = 'ollama'
    throw e
  }
  return res
}

async function json(path, opts) {
  const res = await ollamaFetch(path, opts)
  return res.json()
}

/** Iterate over an NDJSON response body, yielding parsed objects. */
export async function* readNdjson(res) {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true })
    let idx
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim()
      buffer = buffer.slice(idx + 1)
      if (line) yield JSON.parse(line)
    }
  }
  const rest = buffer.trim()
  if (rest) yield JSON.parse(rest)
}

/* ------------------------------ models ------------------------------ */

// gpt-oss can't turn reasoning off; it takes an effort level instead of a bool.
function thinkLevelsFor(name, family) {
  const n = `${name} ${family || ''}`.toLowerCase()
  return /gpt-?oss/.test(n) ? ['low', 'medium', 'high'] : null
}

// "huihui_ai/gemma-4-abliterated:12b-qat" → "gemma-4-abliterated:12b-qat".
// The full name stays available as the model id.
export function prettyLabel(name) {
  return name.split('/').pop().replace(/:latest$/, '')
}

const showCache = new Map()

export function clearShowCache() {
  showCache.clear()
}

// Parse the Modelfile-style `parameters` string from /api/show into an object.
function parseParameters(text = '') {
  const out = {}
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^(\S+)\s+(.+)$/)
    if (!m) continue
    const [, key, raw] = m
    let value = raw.trim().replace(/^"(.*)"$/, '$1')
    const num = Number(value)
    if (value !== '' && !Number.isNaN(num)) value = num
    if (key === 'stop') (out.stop ??= []).push(value)
    else out[key] = value
  }
  return out
}

export async function showModel(name) {
  if (showCache.has(name)) return showCache.get(name)
  const data = await json('/api/show', { method: 'POST', body: { model: name }, timeoutMs: 8000 })
  const info = data.model_info || {}
  const ctxKey = Object.keys(info).find((k) => k.endsWith('.context_length'))
  const result = {
    name,
    capabilities: data.capabilities || [],
    parameters: parseParameters(data.parameters),
    contextLength: ctxKey ? info[ctxKey] : null,
    architecture: info['general.architecture'] || null,
    details: data.details || {},
    system: (data.system || '').trim() || null,
    license: data.license ? String(data.license).slice(0, 4000) : null,
    template: data.template || null,
    modifiedAt: data.modified_at || null,
  }
  showCache.set(name, result)
  return result
}

function toCatalogEntry(m, shown) {
  const details = m.details || {}
  const capabilities = m.capabilities || shown?.capabilities || ['completion']
  return {
    key: `ollama/${m.name}`,
    id: m.name,
    provider: 'ollama',
    label: prettyLabel(m.name),
    local: true,
    capabilities,
    contextWindow: details.context_length || shown?.contextLength || null,
    thinkLevels: thinkLevelsFor(m.name, details.family),
    details: {
      family: details.family || shown?.architecture || null,
      parameterSize: details.parameter_size || null,
      quantization: details.quantization_level || null,
      format: details.format || null,
      size: m.size || 0,
      modifiedAt: m.modified_at || null,
    },
    pricing: null,
  }
}

export async function listModels({ timeoutMs = 3000 } = {}) {
  const data = await json('/api/tags', { timeoutMs })
  const models = data.models || []
  // Older Ollama versions don't include capabilities in /api/tags.
  const entries = await Promise.all(
    models.map(async (m) => {
      if (m.capabilities) return toCatalogEntry(m)
      const shown = await showModel(m.name).catch(() => null)
      return toCatalogEntry(m, shown)
    }),
  )
  return entries.sort((a, b) => a.label.localeCompare(b.label))
}

/** True for models that can only embed (e.g. embeddinggemma), not chat. */
export const isEmbeddingModel = (entry) =>
  entry.capabilities.includes('embedding') && !entry.capabilities.includes('completion')

export async function version({ timeoutMs = 2000 } = {}) {
  const data = await json('/api/version', { timeoutMs })
  return data.version
}

export async function runningModels({ timeoutMs = 2000 } = {}) {
  const data = await json('/api/ps', { timeoutMs })
  return (data.models || []).map((m) => ({
    name: m.name,
    size: m.size,
    sizeVram: m.size_vram,
    contextLength: m.context_length || null,
    expiresAt: m.expires_at,
  }))
}

export async function deleteModel(name) {
  await ollamaFetch('/api/delete', { method: 'DELETE', body: { model: name } })
  clearShowCache()
}

// keep_alive: 0 asks Ollama to evict the model from memory right away.
export async function unloadModel(name) {
  await ollamaFetch('/api/generate', { method: 'POST', body: { model: name, keep_alive: 0 } })
}

export function pullModel(name, signal) {
  return ollamaFetch('/api/pull', { method: 'POST', body: { model: name, stream: true }, signal })
}

/** One-shot, non-streaming chat (used for title generation). */
export async function chatOnce({ model, messages, think, options, keepAlive, format, timeoutMs = 60000 }) {
  const data = await json('/api/chat', {
    method: 'POST',
    timeoutMs,
    body: {
      model,
      messages,
      stream: false,
      ...(think !== undefined ? { think } : {}),
      ...(options ? { options } : {}),
      ...(keepAlive !== undefined ? { keep_alive: keepAlive } : {}),
      ...(format ? { format } : {}),
    },
  })
  return data.message?.content || ''
}
