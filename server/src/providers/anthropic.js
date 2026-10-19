import Anthropic from '@anthropic-ai/sdk'
import { BaseProvider } from './base.js'
import { textWithFiles, imagesOf } from './content.js'

function toAnthropicContent(message) {
  const text = textWithFiles(message)
  const images = imagesOf(message)
  if (images.length === 0) return text
  return [
    ...images.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mime || 'image/png', data: img.data },
    })),
    ...(text ? [{ type: 'text', text }] : []),
  ]
}

export class AnthropicProvider extends BaseProvider {
  static id = 'anthropic'
  static label = 'Anthropic'

  constructor({ apiKey }) {
    super({ apiKey })
    this.client = new Anthropic({ apiKey })
  }

  async streamChat({ model, messages, system, options = {}, signal, onDelta }) {
    // Anthropic expects system as a top-level param, not a message.
    const anthropicMessages = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: toAnthropicContent(m) }))

    let inputTokens = 0
    let outputTokens = 0
    let text = ''
    const startedAt = Date.now()
    let firstTokenAt = null

    const stream = this.client.messages.stream(
      {
        model,
        max_tokens: options.num_predict > 0 ? options.num_predict : 4096,
        ...(options.temperature !== undefined
          ? { temperature: Math.min(1, options.temperature) }
          : {}),
        ...(options.top_p !== undefined ? { top_p: options.top_p } : {}),
        ...(options.top_k !== undefined ? { top_k: options.top_k } : {}),
        ...(options.stop?.length ? { stop_sequences: options.stop } : {}),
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
      firstTokenAt ??= Date.now()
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

    const endedAt = Date.now()
    const genMs = firstTokenAt ? endedAt - firstTokenAt : 0
    const stats = {
      totalMs: endedAt - startedAt,
      evalMs: genMs,
      tokensPerSec: genMs ? +(outputTokens / (genMs / 1000)).toFixed(1) : null,
      doneReason: final?.stop_reason || null,
    }

    return { text, thinking: '', inputTokens, outputTokens, stats }
  }
}
