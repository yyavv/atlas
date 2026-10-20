// Export a conversation as Markdown or JSON.

export function chatToMarkdown(title, messages, labelFor = (m) => m.model || 'Asistan') {
  const lines = [`# ${title || 'Sohbet'}`, '']
  for (const m of messages) {
    if (m.role === 'user') {
      lines.push('## 🧑 Sen', '')
      lines.push(m.content || '')
      for (const a of m.attachments || []) {
        lines.push('', a.type === 'image' ? `_[görsel: ${a.name}]_` : `_[dosya: ${a.name}]_`)
      }
    } else if (m.kind === 'summary') {
      lines.push('---', '', '> **Sohbet özetlendi.** Model bu noktadan öncesini şu özet olarak gördü:', '')
      lines.push(...(m.content || '').split('\n').map((l) => `> ${l}`), '', '---')
    } else if (m.role === 'assistant') {
      lines.push(`## 🤖 ${labelFor(m)}`, '')
      if (m.thinking) {
        lines.push('<details><summary>Düşünce süreci</summary>', '', m.thinking, '', '</details>', '')
      }
      lines.push(m.content || '')
    }
    lines.push('')
  }
  return lines.join('\n')
}

export function chatToJson(chat, messages) {
  return JSON.stringify({ ...chat, messages }, null, 2)
}

export function downloadText(filename, text, mime = 'text/markdown') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function safeFilename(name) {
  return (name || 'sohbet').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80).trim() || 'sohbet'
}
