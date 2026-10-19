import { BaseProvider } from './base.js'
import { ollamaFetch, readNdjson } from './ollamaClient.js'
import { textWithFiles, imagesOf, ThinkTagParser } from './content.js'

const nsToMs = (ns) => (ns ? Math.round(ns / 1e6) : 0)

export class OllamaProvider extends BaseProvider {
  static id = 'ollama'
  static label = 'Ollama'
  static requiresKey = false
  static local = true

  async streamChat({
    model,
    messages,
    system,
    think,
    options,
    keepAlive,
    signal,
    onDelta,
    onThinking,
  }) {
    const ollamaMessages = []
    if (system) ollamaMessages.push({ role: 'system', content: system })
    for (const m of messages) {
      if (m.role !== 'user' && m.role !== 'assistant') continue
      const msg = { role: m.role, content: textWithFiles(m) }
      const images = imagesOf(m)
      if (images.length) msg.images = images.map((i) => i.data)
      ollamaMessages.push(msg)
    }

    const res = await ollamaFetch('/api/chat', {
      method: 'POST',
      signal,
      body: {
        model,
        messages: ollamaMessages,
        stream: true,
        ...(think !== undefined ? { think } : {}),
        ...(options && Object.keys(options).length ? { options } : {}),
        ...(keepAlive ? { keep_alive: keepAlive } : {}),
      },
    })

    const parser = new ThinkTagParser()
    const startedAt = Date.now()
    let firstThinkingAt = null
    let thinkingEndedAt = null
    let text = ''
    let thinking = ''
    let final = null

    const emit = ({ thinking: t, content: c }) => {
      if (t) {
        firstThinkingAt ??= Date.now()
        thinking += t
        onThinking?.(t)
      }
      if (c) {
        if (firstThinkingAt && !thinkingEndedAt) thinkingEndedAt = Date.now()
        text += c
        onDelta?.(c)
      }
    }

    for await (const chunk of readNdjson(res)) {
      if (chunk.error) {
        const e = new Error(chunk.error)
        e.provider = 'ollama'
        throw e
      }
      const msg = chunk.message || {}
      if (msg.thinking) emit({ thinking: msg.thinking, content: '' })
      if (msg.content) emit(parser.push(msg.content))
      if (chunk.done) final = chunk
    }
    emit(parser.flush())

    const evalMs = nsToMs(final?.eval_duration)
    const outputTokens = final?.eval_count || 0
    const stats = {
      totalMs: nsToMs(final?.total_duration) || Date.now() - startedAt,
      loadMs: nsToMs(final?.load_duration),
      promptEvalMs: nsToMs(final?.prompt_eval_duration),
      evalMs,
      cachedTokens: final?.prompt_eval_cached_count || 0,
      tokensPerSec: evalMs ? +(outputTokens / (evalMs / 1000)).toFixed(1) : null,
      thinkingMs: firstThinkingAt ? (thinkingEndedAt || Date.now()) - firstThinkingAt : 0,
      doneReason: final?.done_reason || null,
    }

    return {
      text,
      thinking,
      inputTokens: final?.prompt_eval_count || 0,
      outputTokens,
      stats,
    }
  }
}
