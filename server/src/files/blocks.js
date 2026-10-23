// Files the model writes into its answer as fenced blocks:
//
//   ```file:rapor.pdf
//   # Başlık
//   …
//   ```
//
// The block's content becomes the file (Markdown for pdf/docx, CSV or a
// Markdown table for xlsx, the exact text for everything else).

const OPEN = /^ {0,3}(`{3,}|~{3,})[ \t]*file:[ \t]*(.+?)[ \t]*$/
const close = (fence) => new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`)

/** @returns {{ name: string, content: string }[]} complete blocks only */
export function parseFileBlocks(text = '') {
  const lines = text.split('\n')
  const blocks = []
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(OPEN)
    if (!open) continue
    const end = close(open[1])
    let j = i + 1
    while (j < lines.length && !end.test(lines[j])) j++
    if (j >= lines.length) break // unclosed (cut off) — not a finished file
    blocks.push({ name: open[2], content: lines.slice(i + 1, j).join('\n') })
    i = j
  }
  return blocks
}

/** A safe file name with an extension (default .md). */
export function safeName(raw) {
  let name = String(raw || '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f<>:"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!name || /^\.+$/.test(name)) name = 'dosya'
  if (!/\.[a-z0-9]{1,8}$/i.test(name)) name += '.md'
  if (name.length > 120) {
    const ext = name.slice(name.lastIndexOf('.'))
    name = name.slice(0, 120 - ext.length).trimEnd() + ext
  }
  return name
}

export const extOf = (name) => name.slice(name.lastIndexOf('.') + 1).toLowerCase()
