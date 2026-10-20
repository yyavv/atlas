import { extractText, getDocumentProxy } from 'unpdf'

// Text extraction for uploaded files. PDFs are parsed with pdf.js (via
// unpdf); text keeps per-page boundaries so answers can cite page numbers.

export const MAX_PDF_BYTES = 40 * 1024 * 1024

export class ExtractError extends Error {
  constructor(message, status = 422) {
    super(message)
    this.status = status
  }
}

// pdf.js returns text runs joined by spaces/newlines; tidy that up a little.
function tidy(text) {
  return text
    .replace(/\r/g, '')
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2') // re-join words hyphenated across lines
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** @returns {Promise<{ pages: string[] }>} one entry per page */
export async function extractPdfPages(buffer) {
  if (buffer.length > MAX_PDF_BYTES) throw new ExtractError('PDF çok büyük (en fazla 40 MB).', 413)
  let pdf
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer))
  } catch (err) {
    if (/password/i.test(err?.message || '')) throw new ExtractError('Bu PDF şifre korumalı.')
    throw new ExtractError('PDF okunamadı (bozuk ya da desteklenmeyen dosya).')
  }
  const { text } = await extractText(pdf, { mergePages: false })
  const pages = (Array.isArray(text) ? text : [text]).map(tidy)
  const chars = pages.reduce((n, p) => n + p.length, 0)
  // Scanned PDFs are just images — almost no extractable text.
  if (chars < Math.max(40, pages.length * 15)) {
    throw new ExtractError(
      'Bu PDF’te seçilebilir metin yok (taranmış bir belge olabilir). Sayfaları görsel olarak ekleyebilirsiniz.',
    )
  }
  return { pages }
}

/** Single text blob with page markers, for inlining into a message. */
export function pagesToText(pages) {
  return pages
    .map((p, i) => (p ? `[Sayfa ${i + 1}]\n${p}` : ''))
    .filter(Boolean)
    .join('\n\n')
}
