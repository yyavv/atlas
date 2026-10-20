// Model catalog. Cloud models are listed statically (pricing is USD per 1M
// tokens, used for local cost estimation only); local Ollama models are
// discovered live from the Ollama API.
//
// Every catalog entry has a `key` of the form "<provider>/<model id>", which
// is what the UI selects and sends back. Ollama names may themselves contain
// "/" (e.g. "huihui_ai/gemma-4"), so only the first "/" separates the provider.

import * as ollama from './ollamaClient.js'

const STATIC_MODELS = [
  {
    id: 'claude-opus-4-8',
    label: 'Claude Opus 4.8',
    provider: 'anthropic',
    contextWindow: 200000,
    capabilities: ['completion', 'vision'],
    pricing: { input: 15, output: 75 },
  },
  {
    id: 'claude-sonnet-4-6',
    label: 'Claude Sonnet 4.6',
    provider: 'anthropic',
    contextWindow: 200000,
    capabilities: ['completion', 'vision'],
    pricing: { input: 3, output: 15 },
    default: true,
  },
  {
    id: 'claude-haiku-4-5-20251001',
    label: 'Claude Haiku 4.5',
    provider: 'anthropic',
    contextWindow: 200000,
    capabilities: ['completion', 'vision'],
    pricing: { input: 1, output: 5 },
  },
].map((m) => ({ ...m, key: `${m.provider}/${m.id}`, local: false, thinkLevels: null }))

export function modelKey(provider, id) {
  return `${provider}/${id}`
}

export function parseModelKey(key = '') {
  const idx = key.indexOf('/')
  // Legacy rows stored bare Claude ids.
  if (idx === -1) return { provider: 'anthropic', id: key }
  return { provider: key.slice(0, idx), id: key.slice(idx + 1) }
}

/**
 * Full catalog: static cloud models + whatever Ollama currently has installed.
 * Never throws — Ollama being offline is reported in `ollama.online`.
 */
export async function buildCatalog() {
  const status = { online: false, version: null, url: ollama.ollamaBaseUrl(), error: null }
  let local = []
  let embedModels = []
  let running = []
  try {
    const [models, ver, ps] = await Promise.all([
      ollama.listModels(),
      ollama.version().catch(() => null),
      ollama.runningModels().catch(() => []),
    ])
    local = models.filter((m) => !ollama.isEmbeddingModel(m))
    embedModels = models.filter(ollama.isEmbeddingModel).map((m) => ({ id: m.id, label: m.label, size: m.details.size }))
    running = ps
    status.online = true
    status.version = ver
  } catch (err) {
    status.error = err.message
  }
  const models = [...local, ...STATIC_MODELS]
  const fallback = local[0] || STATIC_MODELS.find((m) => m.default) || STATIC_MODELS[0]
  return { models, embedModels, running, ollama: status, defaultModel: fallback.key }
}

/** Resolve a model key to a catalog entry (looking Ollama models up live). */
export async function resolveModel(key) {
  const { provider, id } = parseModelKey(key)
  if (provider === 'ollama') {
    if (!id) return null
    const shown = await ollama.showModel(id).catch(() => null)
    return {
      key: modelKey('ollama', id),
      id,
      provider: 'ollama',
      label: ollama.prettyLabel(id),
      local: true,
      capabilities: shown?.capabilities || ['completion'],
      contextWindow: shown?.contextLength || null,
      thinkLevels: /gpt-?oss/i.test(`${id} ${shown?.details?.family || ''}`)
        ? ['low', 'medium', 'high']
        : null,
      pricing: null,
    }
  }
  return STATIC_MODELS.find((m) => m.provider === provider && m.id === id) || null
}

export function defaultStaticModel() {
  return STATIC_MODELS.find((m) => m.default) || STATIC_MODELS[0]
}

// Estimate cost in USD from token counts. Local models are free.
export function estimateCost(model, inputTokens = 0, outputTokens = 0) {
  if (!model?.pricing) return 0
  const { input, output } = model.pricing
  return (inputTokens / 1_000_000) * input + (outputTokens / 1_000_000) * output
}
