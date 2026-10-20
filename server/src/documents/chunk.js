// Split document text into overlapping chunks for embedding. Chunks follow
// paragraph and sentence boundaries where possible and remember the page
// they start on, so answers can cite "rapor.pdf, s. 3".

const TARGET = 1100 // characters per chunk (≈ 250–300 tokens)
const MAX = 1600
const OVERLAP = 200
const MIN_PAGE_CHUNK = 250 // start a new chunk at a page break once this much is buffered

function splitSentences(text) {
  return text.match(/[^.!?…\n]+(?:[.!?…]+|\n|$)\s*/g) || [text]
}

// Break a paragraph that's too long on its own into sentence-sized pieces.
function pieces(paragraph) {
  if (paragraph.length <= MAX) return [paragraph]
  const out = []
  for (const sentence of splitSentences(paragraph)) {
    if (sentence.length <= MAX) out.push(sentence)
    else for (let i = 0; i < sentence.length; i += MAX) out.push(sentence.slice(i, i + MAX))
  }
  return out
}

// The tail of a chunk, starting at a word boundary, carried into the next one.
function overlapTail(text) {
  if (text.length <= OVERLAP) return text
  const tail = text.slice(-OVERLAP)
  const space = tail.indexOf(' ')
  return space === -1 ? tail : tail.slice(space + 1)
}

/**
 * @param {string[]} pages  page texts (a plain text file is a single "page")
 * @param {{ paged?: boolean }} opts  whether page numbers are meaningful
 * @returns {{ idx: number, page: number|null, text: string }[]}
 */
export function chunkPages(pages, { paged = true } = {}) {
  const chunks = []
  let buf = '' // current chunk text (starts with the previous chunk's tail)
  let fresh = 0 // characters added since the last flush (excluding overlap)
  let bufPage = null

  // `overlap: false` at page breaks keeps one page's text out of the next
  // page's chunk (and its page number).
  const flush = ({ overlap = true } = {}) => {
    const text = buf.trim()
    if (text && fresh > 0) chunks.push({ idx: chunks.length, page: paged ? bufPage : null, text })
    buf = text && overlap ? overlapTail(text) : ''
    fresh = 0
  }

  pages.forEach((pageText, i) => {
    // Prefer chunk boundaries at page breaks so citations point to the right page.
    if (paged && i > 0 && fresh >= MIN_PAGE_CHUNK) flush({ overlap: false })
    const paragraphs = pageText.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    for (const para of paragraphs.filter(Boolean)) {
      pieces(para).forEach((piece, j) => {
        if (fresh > 0 && buf.length + piece.length > TARGET) flush()
        if (fresh === 0) bufPage = i + 1
        // Sentences of one paragraph run on; paragraphs get a line break.
        buf += buf ? (j === 0 ? '\n' : ' ') + piece.trim() : piece.trim()
        fresh += piece.length
      })
    }
  })
  flush()
  return chunks
}
