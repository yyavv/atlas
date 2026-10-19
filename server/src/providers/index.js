import { AnthropicProvider } from './anthropic.js'
import { OllamaProvider } from './ollama.js'
import { ApiKeys } from '../database/repositories.js'

// Register provider classes here. Adding a provider = one line.
const REGISTRY = {
  [OllamaProvider.id]: OllamaProvider,
  [AnthropicProvider.id]: AnthropicProvider,
  // [OpenAIProvider.id]: OpenAIProvider,
}

// Optional environment fallback for each provider's key. A key saved in the
// app (Settings) always takes precedence; this is mainly for headless/dev use.
const ENV_KEYS = {
  [AnthropicProvider.id]: 'ANTHROPIC_API_KEY',
  // openai: 'OPENAI_API_KEY',
}

export function listProviders() {
  return Object.values(REGISTRY).map((P) => ({
    id: P.id,
    label: P.label,
    requiresKey: P.requiresKey,
    local: P.local,
  }))
}

export function providerLabel(providerId) {
  return REGISTRY[providerId]?.label || providerId
}

/** Provider id -> whether it's usable (key configured, or no key needed). */
export function providerAvailability() {
  const keys = ApiKeys.status()
  const out = {}
  for (const P of Object.values(REGISTRY)) {
    out[P.id] = !P.requiresKey || Boolean(keys[P.id] || process.env[ENV_KEYS[P.id]])
  }
  return out
}

/**
 * Build a provider instance for the given provider id, pulling the API key
 * from local storage. Throws a friendly error if no key is configured.
 */
export function createProvider(providerId) {
  const ProviderClass = REGISTRY[providerId]
  if (!ProviderClass) {
    const err = new Error(`Unknown provider: ${providerId}`)
    err.status = 400
    throw err
  }
  if (!ProviderClass.requiresKey) return new ProviderClass({})

  const apiKey = ApiKeys.getKey(providerId) || process.env[ENV_KEYS[providerId]]
  if (!apiKey) {
    const err = new Error(`No API key configured for ${providerId}. Add one in Settings.`)
    err.status = 401
    err.code = 'NO_API_KEY'
    throw err
  }
  return new ProviderClass({ apiKey })
}
