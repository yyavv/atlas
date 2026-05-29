import Anthropic from '@anthropic-ai/sdk'
import { BaseProvider } from './base.js'

export class AnthropicProvider extends BaseProvider {
  static id = 'anthropic'
  static label = 'Anthropic'

  constructor({ apiKey }) {
    super({ apiKey })
    this.client = new Anthropic({ apiKey })
  }

  async streamChat({
    model,
    messages,
    system,
    maxTokens = 4096,
    temperature = 1,
    signal,
    onDelta,
    onUsage,
  }) {
    // Anthropic expects system as a top-level param, not a message.
    const anthropicMessages = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: m.content }))

    let inputTokens = 0
    let outputTokens = 0
    let text = ''

    const stream = this.client.messages.stream(
      {
        model,
        max_tokens: maxTokens,
        temperature,
        ...(system ? { system } : {}),
        messages: anthropicMessages,
      },
      { signal }
    )

    // IMPORTANT: attach an 'error' listener. The SDK stream is an EventEmitter,
    // and an emitted 'error' with no listener throws an uncaught exception that
    // would crash the server. The actual error is surfaced via finalMessage()
    // rejecting below, which the route catches and reports to the client.
    stream.on('error', () => {})

    stream.on('text', (delta) => {
      text += delta
      onDelta?.(delta)
    })

    // message_start carries input token usage; message_delta carries output.
    stream.on('streamEvent', (event) => {
      if (event.type === 'message_start' && event.message?.usage) {
        inputTokens = event.message.usage.input_tokens ?? inputTokens
      }
      if (event.type === 'message_delta' && event.usage) {
        outputTokens = event.usage.output_tokens ?? outputTokens
      }
    })

    const final = await stream.finalMessage()
    if (final?.usage) {
      inputTokens = final.usage.input_tokens ?? inputTokens
      outputTokens = final.usage.output_tokens ?? outputTokens
    }

    onUsage?.({ inputTokens, outputTokens })
    return { text, inputTokens, outputTokens }
  }
}
