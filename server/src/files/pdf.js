import pdfmake from 'pdfmake'
import { marked } from 'marked'
import { font } from './fonts.js'
import { runs, decode } from './inline.js'

// Markdown → PDF with pdfmake: headings, paragraphs, lists, tables, code,
// quotes and rules, in Noto Sans so Turkish text renders correctly.

const ACCENT = '#c2410c'
const MUTED = '#6b7280'
const CODE_BG = '#f4f4f5'
const RULE = '#e5e7eb'

let ready = false
function setup() {
  if (ready) return
  for (const name of [
    'NotoSans-Regular.ttf',
    'NotoSans-Bold.ttf',
    'NotoSans-Italic.ttf',
    'NotoSans-BoldItalic.ttf',
    'NotoSansMono-Regular.ttf',
    'NotoSansMono-Bold.ttf',
  ]) {
    pdfmake.virtualfs.writeFileSync(name, font(name))
  }
  pdfmake.setFonts({
    Sans: {
      normal: 'NotoSans-Regular.ttf',
      bold: 'NotoSans-Bold.ttf',
      italics: 'NotoSans-Italic.ttf',
      bolditalics: 'NotoSans-BoldItalic.ttf',
    },
    Mono: {
      normal: 'NotoSansMono-Regular.ttf',
      bold: 'NotoSansMono-Bold.ttf',
      italics: 'NotoSansMono-Regular.ttf',
      bolditalics: 'NotoSansMono-Bold.ttf',
    },
  })
  // Documents come from the model — never let them fetch URLs or read disk.
  pdfmake.setUrlAccessPolicy(() => false)
  pdfmake.setLocalAccessPolicy(() => false)
  ready = true
}

function text(tokens) {
  return runs(tokens).map((r) => ({
    text: r.text,
    bold: r.bold,
    italics: r.italics,
    ...(r.code ? { font: 'Mono', fontSize: 9, background: CODE_BG } : {}),
    ...(r.strike ? { decoration: 'lineThrough' } : {}),
    ...(r.link ? { link: r.link, color: ACCENT, decoration: 'underline' } : {}),
  }))
}

const HEADINGS = { 1: 20, 2: 15, 3: 12.5, 4: 11, 5: 10.5, 6: 10.5 }

function blocks(tokens) {
  const out = []
  for (const t of tokens) {
    switch (t.type) {
      case 'heading':
        out.push({
          text: text(t.tokens),
          fontSize: HEADINGS[t.depth],
          bold: true,
          color: t.depth === 1 ? '#111827' : '#1f2937',
          margin: [0, t.depth === 1 ? 4 : 12, 0, t.depth <= 2 ? 6 : 4],
        })
        if (t.depth <= 2) {
          out.push({
            canvas: [{ type: 'line', x1: 0, y1: 0, x2: 483, y2: 0, lineWidth: t.depth === 1 ? 1.2 : 0.6, lineColor: t.depth === 1 ? ACCENT : RULE }],
            margin: [0, 0, 0, 8],
          })
        }
        break
      case 'paragraph':
        out.push({ text: text(t.tokens), margin: [0, 0, 0, 7] })
        break
      case 'text':
        out.push({ text: text(t.tokens || [t]), margin: [0, 0, 0, 3] })
        break
      case 'list': {
        const items = t.items.map((item) => {
          const inner = blocks(item.tokens)
          const body = inner.length === 1 ? { ...inner[0], margin: [0, 0, 0, 2] } : { stack: inner }
          return item.task
            ? { text: [{ text: item.checked ? '[x] ' : '[ ] ', font: 'Mono' }, ...[].concat(body.text || '')], listType: 'none', margin: [0, 0, 0, 2] }
            : body
        })
        out.push({
          [t.ordered ? 'ol' : 'ul']: items,
          ...(t.ordered && t.start > 1 ? { start: t.start } : {}),
          margin: [4, 0, 0, 7],
        })
        break
      }
      case 'code':
        out.push({
          table: {
            widths: ['*'],
            body: [[{ text: decode(t.text), font: 'Mono', fontSize: 8.5, preserveLeadingSpaces: true, lineHeight: 1.25 }]],
          },
          layout: {
            fillColor: () => CODE_BG,
            hLineWidth: () => 0,
            vLineWidth: () => 0,
            paddingLeft: () => 8,
            paddingRight: () => 8,
            paddingTop: () => 6,
            paddingBottom: () => 6,
          },
          margin: [0, 2, 0, 9],
        })
        break
      case 'blockquote':
        out.push({
          table: { widths: ['*'], body: [[{ stack: blocks(t.tokens), color: '#374151', italics: true }]] },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: (i) => (i === 0 ? 2 : 0),
            vLineColor: () => ACCENT,
            paddingLeft: () => 10,
            paddingTop: () => 2,
            paddingBottom: () => 0,
          },
          margin: [0, 2, 0, 8],
        })
        break
      case 'table': {
        const align = (i) => t.align[i] || 'left'
        out.push({
          table: {
            headerRows: 1,
            widths: t.header.map(() => '*'),
            body: [
              t.header.map((c, i) => ({ text: text(c.tokens), bold: true, alignment: align(i) })),
              ...t.rows.map((row) => row.map((c, i) => ({ text: text(c.tokens), alignment: align(i) }))),
            ],
          },
          layout: {
            fillColor: (row) => (row === 0 ? '#f3f4f6' : null),
            hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
            vLineWidth: () => 0,
            hLineColor: () => '#d1d5db',
            paddingTop: () => 4,
            paddingBottom: () => 4,
          },
          fontSize: 9.5,
          margin: [0, 2, 0, 10],
        })
        break
      }
      case 'hr':
        out.push({
          canvas: [{ type: 'line', x1: 0, y1: 0, x2: 483, y2: 0, lineWidth: 0.6, lineColor: RULE }],
          margin: [0, 6, 0, 10],
        })
        break
      case 'html':
        if (t.text.trim()) out.push({ text: t.text.replace(/<[^>]+>/g, ''), margin: [0, 0, 0, 6] })
        break
      default:
        break // space, def …
    }
  }
  return out
}

/** @returns {Promise<Buffer>} */
export async function markdownToPdf(markdown, { title } = {}) {
  setup()
  const doc = {
    info: { title: title || 'Belge', creator: 'Atlas' },
    pageSize: 'A4',
    pageMargins: [56, 56, 56, 60],
    defaultStyle: { font: 'Sans', fontSize: 10.5, lineHeight: 1.3, color: '#1f2937' },
    content: blocks(marked.lexer(markdown)),
    footer: (page, pages) =>
      pages > 1
        ? { text: `${page} / ${pages}`, alignment: 'center', fontSize: 8, color: MUTED, margin: [0, 20, 0, 0] }
        : null,
  }
  return pdfmake.createPdf(doc).getBuffer()
}
