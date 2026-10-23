// Flatten marked's inline tokens into styled runs shared by the PDF and DOCX
// writers: { text, bold, italics, code, strike, link }.
export function runs(tokens = [], style = {}) {
  const out = []
  for (const t of tokens) {
    switch (t.type) {
      case 'strong':
        out.push(...runs(t.tokens, { ...style, bold: true }))
        break
      case 'em':
        out.push(...runs(t.tokens, { ...style, italics: true }))
        break
      case 'del':
        out.push(...runs(t.tokens, { ...style, strike: true }))
        break
      case 'codespan':
        out.push({ ...style, text: decode(t.text), code: true })
        break
      case 'link':
        out.push(...runs(t.tokens, { ...style, link: t.href }))
        break
      case 'br':
        out.push({ ...style, text: '\n' })
        break
      case 'image':
        out.push({ ...style, text: t.text || t.href })
        break
      default:
        if (t.tokens?.length) out.push(...runs(t.tokens, style))
        else out.push({ ...style, text: decode(t.text ?? t.raw ?? '') })
    }
  }
  return out
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }
export const decode = (s = '') => s.replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m])
