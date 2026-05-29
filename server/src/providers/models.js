// Central model catalog. Pricing is USD per 1M tokens and is used for local
// cost estimation only — update freely as provider pricing changes.
//
// Each entry: { id, label, provider, contextWindow, pricing: { input, output } }

export const MODELS = [
  // --- Anthropic (Claude) ---
  {
    id: 'claude-opus-4-8',
    label: 'Claude Opus 4.8',
    provider: 'anthropic',
    contextWindow: 200000,
    pricing: { input: 15, output: 75 },
    default: false,
  },
  {
    id: 'claude-sonnet-4-6',
    label: 'Claude Sonnet 4.6',
    provider: 'anthropic',
    contextWindow: 200000,
    pricing: { input: 3, output: 15 },
    default: true,
  },
  {
    id: 'claude-haiku-4-5-20251001',
    label: 'Claude Haiku 4.5',
    provider: 'anthropic',
    contextWindow: 200000,
    pricing: { input: 1, output: 5 },
    default: false,
  },

  // --- Placeholders for future providers (kept disabled until wired up) ---
  // { id: 'gpt-4o', label: 'GPT-4o', provider: 'openai',
  //   contextWindow: 128000, pricing: { input: 2.5, output: 10 } },
  // { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', provider: 'gemini',
  //   contextWindow: 1000000, pricing: { input: 0.1, output: 0.4 } },
]

const byId = new Map(MODELS.map((m) => [m.id, m]))

export function getModel(id) {
  return byId.get(id)
}

export function defaultModel() {
  return MODELS.find((m) => m.default) || MODELS[0]
}

// Estimate cost in USD from token counts for a given model id.
export function estimateCost(modelId, inputTokens = 0, outputTokens = 0) {
  const model = byId.get(modelId)
  if (!model) return 0
  const { input, output } = model.pricing
  return (inputTokens / 1_000_000) * input + (outputTokens / 1_000_000) * output
}
