/**
 * BaseProvider — the contract every AI provider must implement.
 *
 * The rest of the app only ever talks to this interface, so adding OpenAI,
 * Gemini, DeepSeek or OpenRouter later is a matter of dropping in a new
 * subclass and registering it — no changes to routes or the UI.
 */
export class BaseProvider {
  /** @param {{ apiKey?: string }} opts */
  constructor({ apiKey } = {}) {
    if (new.target === BaseProvider) {
      throw new Error('BaseProvider is abstract')
    }
    this.apiKey = apiKey
  }

  /** Stable identifier, e.g. "anthropic". */
  static id = 'base'

  /** Human-readable name shown in the UI. */
  static label = 'Base'

  /** Whether an API key must be configured before use. */
  static requiresKey = true

  /** Runs on this machine (no per-token cost). */
  static local = false

  /**
   * Stream a chat completion.
   *
   * @param {object} params
   * @param {string} params.model              Model id (provider-native name).
   * @param {Array<{role,content,attachments}>} params.messages  Conversation turns.
   * @param {string} [params.system]           Optional system prompt.
   * @param {boolean|string} [params.think]    Reasoning toggle / effort level, when supported.
   * @param {object} [params.options]          Sampling options (temperature, top_p, num_ctx, …).
   * @param {string} [params.keepAlive]        How long a local model stays loaded.
   * @param {AbortSignal} [params.signal]
   * @param {(text: string) => void} params.onDelta      Called with each answer chunk.
   * @param {(text: string) => void} [params.onThinking] Called with each reasoning chunk.
   * @returns {Promise<{text, thinking, inputTokens, outputTokens, stats}>}
   */
  async streamChat() {
    throw new Error('streamChat() not implemented')
  }
}
