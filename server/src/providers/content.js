// Helpers shared by providers for turning stored messages (text + attachments)
// into what each API expects.

/** Message text with any attached text files appended as tagged blocks. */
export function textWithFiles(message) {
  const files = (message.attachments || []).filter((a) => a.type === 'text')
  if (files.length === 0) return message.content || ''
  const blocks = files.map((f) => `<file name="${f.name}">\n${f.content}\n</file>`)
  return [message.content || '', ...blocks].filter(Boolean).join('\n\n')
}

export function imagesOf(message) {
  return (message.attachments || []).filter((a) => a.type === 'image' && a.data)
}

/**
 * Splits `<think>…</think>` out of streamed content for models that emit
 * reasoning inline instead of through Ollama's native `thinking` field.
 * Only a think tag at the very start of the reply is treated as reasoning.
 */
export class ThinkTagParser {
  static OPEN = '<think>'
  static CLOSE = '</think>'

  constructor() {
    this.state = 'start' // start | think | content
    this.buf = ''
  }

  push(chunk) {
    const out = { thinking: '', content: '' }
    if (!chunk) return out
    if (this.state === 'content') {
      out.content = chunk
      return out
    }
    this.buf += chunk

    if (this.state === 'start') {
      const trimmed = this.buf.trimStart()
      const { OPEN } = ThinkTagParser
      if (trimmed.length < OPEN.length && OPEN.startsWith(trimmed)) return out // undecided
      if (trimmed.startsWith(OPEN)) {
        this.state = 'think'
        this.buf = trimmed.slice(OPEN.length)
      } else {
        this.state = 'content'
        out.content = this.buf
        this.buf = ''
        return out
      }
    }

    // state === 'think'
    const { CLOSE } = ThinkTagParser
    const idx = this.buf.indexOf(CLOSE)
    if (idx !== -1) {
      out.thinking = this.buf.slice(0, idx)
      out.content = this.buf.slice(idx + CLOSE.length).replace(/^\s+/, '')
      this.buf = ''
      this.state = 'content'
    } else {
      // Hold back a tail that could be the start of a split closing tag.
      const safe = Math.max(0, this.buf.length - (CLOSE.length - 1))
      out.thinking = this.buf.slice(0, safe)
      this.buf = this.buf.slice(safe)
    }
    return out
  }

  flush() {
    const out = { thinking: '', content: '' }
    if (this.state === 'think') out.thinking = this.buf
    else out.content = this.buf
    this.buf = ''
    return out
  }
}
