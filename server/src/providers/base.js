/**
 * BaseProvider — the contract every AI provider must implement.
 *
 * The rest of the app only ever talks to this interface, so adding OpenAI,
 * Gemini, DeepSeek or OpenRouter later is a matter of dropping in a new
 * subclass and registering it — no changes to routes or the UI.
 */
export class BaseProvider {
  /** @param {{ apiKey: string }} opts */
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

  /**
   * Stream a chat completion.
   *
   * @param {object} params
   * @param {string} params.model              Model id from the catalog.
   * @param {Array<{role,content}>} params.messages  Conversation turns.
   * @param {string} [params.system]           Optional system prompt.
   * @param {number} [params.maxTokens]
   * @param {number} [params.temperature]
   * @param {AbortSignal} [params.signal]
   * @param {(text: string) => void} params.onDelta   Called with each text chunk.
   * @param {(usage: {inputTokens,outputTokens}) => void} [params.onUsage]
   * @returns {Promise<{text, inputTokens, outputTokens}>}
   */
  async streamChat() {
    throw new Error('streamChat() not implemented')
  }
}
