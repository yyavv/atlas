// Mirrors server/src/files/blocks.js — the name the server gives a
// ```file:name.ext block, so the card can find its rendered file.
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

export const KIND_LABELS = {
  pdf: 'PDF belgesi',
  docx: 'Word belgesi',
  xlsx: 'Excel tablosu',
  csv: 'CSV tablosu',
  md: 'Markdown',
  txt: 'Metin',
  json: 'JSON',
  html: 'HTML sayfası',
}
