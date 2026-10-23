import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import { marked } from 'marked'
import { runs, decode } from './inline.js'

// Markdown → Word (.docx): headings use Word's own heading styles, so the
// navigation pane and table of contents work.

const MONO = 'Consolas'
const CODE_FILL = 'F4F4F5'
const ACCENT = 'C2410C'
const HEADINGS = [null, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6]
const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT }

function inline(tokens, extra = {}) {
  return runs(tokens).map((r) => {
    const run = new TextRun({
      text: r.text,
      bold: r.bold || extra.bold,
      italics: r.italics || extra.italics,
      strike: r.strike,
      ...(r.code ? { font: MONO, size: 19, shading: { type: ShadingType.CLEAR, fill: CODE_FILL } } : {}),
      ...(r.link ? { style: 'Hyperlink' } : {}),
    })
    return r.link ? new ExternalHyperlink({ link: r.link, children: [run] }) : run
  })
}

function convert(tokens, ctx) {
  const out = []
  for (const t of tokens) {
    switch (t.type) {
      case 'heading':
        out.push(new Paragraph({ heading: HEADINGS[t.depth], children: inline(t.tokens) }))
        break
      case 'paragraph':
      case 'text':
        out.push(
          new Paragraph({
            children: inline(t.tokens || [t]),
            ...(ctx.list ? ctx.list : {}),
            ...(ctx.quote ? quoteStyle : {}),
            spacing: { after: ctx.list ? 60 : 160 },
          }),
        )
        break
      case 'list': {
        const level = ctx.level ?? 0
        const instance = t.ordered ? ++ctx.counter.n : 0
        for (const item of t.items) {
          const list = t.ordered
            ? { numbering: { reference: 'ordered', level, instance } }
            : { bullet: { level } }
          let first = true
          for (const child of item.tokens) {
            if (child.type === 'list') {
              out.push(...convert([child], { ...ctx, level: level + 1, list: null }))
            } else {
              const box = item.task && first ? [new TextRun({ text: item.checked ? '☑ ' : '☐ ' })] : []
              const [p] = convert([child], { ...ctx, list: first ? list : { indent: { left: 720 * (level + 1) } } })
              if (p) out.push(box.length ? new Paragraph({ ...list, children: [...box, ...inline(child.tokens || [child])], spacing: { after: 60 } }) : p)
              first = false
            }
          }
        }
        out.push(new Paragraph({ spacing: { after: 60 } }))
        break
      }
      case 'code':
        out.push(
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: CODE_FILL },
            spacing: { before: 60, after: 200 },
            children: decode(t.text)
              .split('\n')
              .map((line, i) => new TextRun({ text: line, font: MONO, size: 18, break: i ? 1 : 0 })),
          }),
        )
        break
      case 'blockquote':
        out.push(...convert(t.tokens, { ...ctx, quote: true }))
        break
      case 'table':
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            // A4 text width (~9000 twips) split evenly — some viewers ignore the percentage.
            columnWidths: t.header.map(() => Math.floor(9000 / t.header.length)),
            rows: [
              new TableRow({
                tableHeader: true,
                children: t.header.map(
                  (c, i) =>
                    new TableCell({
                      shading: { type: ShadingType.CLEAR, fill: 'F3F4F6' },
                      children: [new Paragraph({ alignment: ALIGN[t.align[i]], children: inline(c.tokens, { bold: true }) })],
                    }),
                ),
              }),
              ...t.rows.map(
                (row) =>
                  new TableRow({
                    children: row.map(
                      (c, i) =>
                        new TableCell({ children: [new Paragraph({ alignment: ALIGN[t.align[i]], children: inline(c.tokens) })] }),
                    ),
                  }),
              ),
            ],
          }),
          new Paragraph({ spacing: { after: 120 } }),
        )
        break
      case 'hr':
        out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D1D5DB', space: 1 } }, spacing: { after: 200 } }))
        break
      case 'html':
        if (t.text.trim()) out.push(new Paragraph({ text: t.text.replace(/<[^>]+>/g, '') }))
        break
      default:
        break
    }
  }
  return out
}

const quoteStyle = {
  indent: { left: 360 },
  border: { left: { style: BorderStyle.SINGLE, size: 18, color: ACCENT, space: 10 } },
}

/** @returns {Promise<Buffer>} */
export async function markdownToDocx(markdown, { title } = {}) {
  const children = convert(marked.lexer(markdown), { counter: { n: 0 } })
  const doc = new Document({
    title: title || 'Belge',
    creator: 'Atlas',
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 } } },
    },
    numbering: {
      config: [
        {
          reference: 'ordered',
          levels: [0, 1, 2, 3].map((level) => ({
            level,
            format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN, LevelFormat.DECIMAL][level],
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [{ children }],
  })
  return Packer.toBuffer(doc)
}
