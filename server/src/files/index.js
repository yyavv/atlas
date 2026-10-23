import { markdownToPdf } from './pdf.js'
import { markdownToDocx } from './docx.js'
import { toXlsx } from './xlsx.js'
import { extOf, safeName } from './blocks.js'

export { parseFileBlocks, safeName } from './blocks.js'

const TEXT_MIME = {
  md: 'text/markdown',
  txt: 'text/plain',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  json: 'application/json',
  html: 'text/html',
  htm: 'text/html',
  xml: 'application/xml',
  svg: 'image/svg+xml',
  yaml: 'application/yaml',
  yml: 'application/yaml',
  ics: 'text/calendar',
}

const RENDERERS = {
  pdf: { mime: 'application/pdf', render: markdownToPdf },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', render: markdownToDocx },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', render: toXlsx },
}

/**
 * Turn a block's content into the real file.
 * @returns {Promise<{ name: string, mime: string, data: Buffer }>}
 */
export async function renderFile(rawName, content) {
  const name = safeName(rawName)
  const ext = extOf(name)
  const title = name.replace(/\.[^.]+$/, '')
  const renderer = RENDERERS[ext]
  if (renderer) return { name, mime: renderer.mime, data: await renderer.render(content, { title }) }
  // Text formats: as written. A BOM lets Excel open Turkish CSVs correctly.
  const body = ext === 'csv' || ext === 'tsv' ? `﻿${content}` : content
  return { name, mime: TEXT_MIME[ext] || 'text/plain', data: Buffer.from(body.endsWith('\n') ? body : `${body}\n`, 'utf8') }
}

/** System-prompt note that teaches the model the file block convention. */
export const FILE_INSTRUCTIONS = `You can create files the user can download. When the user asks for a file or document (PDF, Word, Excel, CSV, Markdown, code, …), write its complete content in a fenced block whose info string is file: plus the file name, for example:
\`\`\`file:rapor.pdf
# Başlık
…
\`\`\`
- .pdf and .docx: write the content in Markdown (headings, lists, tables, bold…); the app lays it out.
- .xlsx: write a Markdown table (one table per sheet, a heading above each names the sheet) or CSV.
- Any other extension: write the exact file content.
Inside a file block, fence code with ~~~ instead of \`\`\`. Use one block per file and a short, descriptive file name in the user's language. Only create a file when one is wanted; the app shows it as a download card, so don't paste the content again outside the block.`
