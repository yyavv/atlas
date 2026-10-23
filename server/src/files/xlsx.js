import ExcelJS from 'exceljs'
import { marked } from 'marked'
import { runs } from './inline.js'

// CSV or Markdown table(s) → Excel. Each Markdown table becomes a sheet named
// after the heading above it; numbers become real numbers.

const plain = (tokens) => runs(tokens).map((r) => r.text).join('')
const allBold = (tokens) => {
  const r = runs(tokens).filter((x) => x.text.trim())
  return r.length > 0 && r.every((x) => x.bold)
}

function sheetsFromMarkdown(markdown) {
  const sheets = []
  let heading = null
  for (const t of marked.lexer(markdown)) {
    if (t.type === 'heading') heading = plain(t.tokens)
    if (t.type === 'table') {
      sheets.push({
        name: heading || `Sayfa ${sheets.length + 1}`,
        rows: [t.header.map((c) => plain(c.tokens)), ...t.rows.map((r) => r.map((c) => plain(c.tokens)))],
        // **Toplam** rows stay bold
        boldRows: t.rows.map((r, i) => (r.every((c) => !c.text.trim() || allBold(c.tokens)) ? i + 2 : 0)).filter(Boolean),
      })
      heading = null
    }
  }
  return sheets
}

/** Minimal RFC 4180 parser; picks , ; or tab from the first line. */
export function parseCsv(text) {
  const first = text.split('\n', 1)[0]
  const delimiter = [',', ';', '\t'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0]
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && !cell) quoted = true
    else if (ch === delimiter) row.push(cell), (cell = '')
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

// "73.500" / "1.234,56" (Turkish) and "1,234.56" / "12.5" (English) → numbers.
function toValue(raw) {
  const s = String(raw).trim()
  if (!/^-?[\d.,]+%?$/.test(s) || !/\d/.test(s)) return s
  const pct = s.endsWith('%')
  let n = pct ? s.slice(0, -1) : s
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(n)) n = n.replace(/,/g, '')
  else n = n.replace(',', '.')
  const v = Number(n)
  if (!Number.isFinite(v) || /^0\d/.test(s)) return s // keep IDs like 00123
  return pct ? v / 100 : v
}

const sheetName = (name, used) => {
  let base = name.replace(/[[\]*?:/\\]/g, '').trim().slice(0, 31) || 'Sayfa'
  let n = 2
  let out = base
  while (used.has(out.toLowerCase())) out = `${base.slice(0, 28)} (${n++})`
  used.add(out.toLowerCase())
  return out
}

/** @returns {Promise<Buffer>} */
export async function toXlsx(content, { title } = {}) {
  let sheets = /^\s*\|.*\|\s*$/m.test(content) ? sheetsFromMarkdown(content) : []
  if (!sheets.length) sheets = [{ name: title || 'Sayfa 1', rows: parseCsv(content.trim()) }]

  const wb = new ExcelJS.Workbook()
  wb.creator = 'Atlas'
  const used = new Set()
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheetName(sheet.name, used), { views: [{ state: 'frozen', ySplit: 1 }] })
    sheet.rows.forEach((r, i) => ws.addRow(i === 0 ? r : r.map(toValue)))
    const header = ws.getRow(1)
    header.font = { bold: true }
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } }
    for (const n of sheet.boldRows || []) ws.getRow(n).font = { bold: true }
    const cols = Math.max(...sheet.rows.map((r) => r.length))
    if (sheet.rows.length > 1 && cols > 0) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols } }
    for (let c = 1; c <= cols; c++) {
      const width = Math.max(...sheet.rows.map((r) => String(r[c - 1] ?? '').length))
      ws.getColumn(c).width = Math.min(60, Math.max(8, width + 2))
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}
