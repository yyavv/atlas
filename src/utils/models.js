// Helpers for working with catalog model entries on the client.

export const supports = (model, capability) => Boolean(model?.capabilities?.includes(capability))

export function findModel(models, key) {
  return models.find((m) => m.key === key) || null
}

/** Catalog key for a stored message/chat (provider + model id). */
export function keyOf(provider, id) {
  if (!id) return null
  return `${provider || 'anthropic'}/${id}`
}

/**
 * The `think` value to send for a model given the user's saved preference:
 * undefined (unsupported) | boolean | effort level.
 */
export function effectiveThink(model, prefs = {}) {
  if (!supports(model, 'thinking')) return undefined
  if (model.thinkLevels) {
    return model.thinkLevels.includes(prefs.think) ? prefs.think : 'medium'
  }
  return prefs.think === undefined ? true : Boolean(prefs.think)
}

export const THINK_LEVEL_LABELS = { low: 'Düşük', medium: 'Orta', high: 'Yüksek' }

// Fill in {{date}}, {{time}}, {{model}} placeholders in a system prompt.
export function renderSystemPrompt(text, model) {
  if (!text) return ''
  const now = new Date()
  return text
    .replaceAll('{{date}}', now.toLocaleDateString('tr-TR', { dateStyle: 'full' }))
    .replaceAll('{{time}}', now.toLocaleTimeString('tr-TR', { timeStyle: 'short' }))
    .replaceAll('{{model}}', model?.label || '')
}
