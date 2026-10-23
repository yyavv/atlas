import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { Router } from 'express'
import { extractPdfPages, pagesToText, ExtractError } from '../documents/extract.js'
import { Chats, Files, Messages } from '../database/repositories.js'
import { renderFile, safeName } from '../files/index.js'

const router = Router()

/**
 * POST /api/files/extract  { name, mime, data (base64) }
 * → { type: 'text', name, content, pages, kind: 'pdf' }
 */
router.post('/extract', async (req, res, next) => {
  const { name = 'belge.pdf', mime = '', data } = req.body || {}
  if (typeof data !== 'string' || !data) return res.status(400).json({ error: 'Dosya verisi yok.' })
  const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(name)
  if (!isPdf) return res.status(415).json({ error: 'Bu dosya türü desteklenmiyor.' })

  try {
    const buffer = Buffer.from(data.replace(/^data:[^;]+;base64,/, ''), 'base64')
    const { pages } = await extractPdfPages(buffer)
    res.json({ type: 'text', kind: 'pdf', name, pages: pages.length, content: pagesToText(pages) })
  } catch (err) {
    if (err instanceof ExtractError) return res.status(err.status).json({ error: err.message })
    next(err)
  }
})

/* ------------------------- created files ------------------------- */

const DOWNLOADS = path.join(os.homedir(), 'Downloads')

// "rapor.pdf" → "rapor (2).pdf" when taken.
function freePath(dir, name) {
  const ext = path.extname(name)
  const base = name.slice(0, name.length - ext.length)
  let candidate = path.join(dir, name)
  for (let n = 2; fs.existsSync(candidate); n++) candidate = path.join(dir, `${base} (${n})${ext}`)
  return candidate
}

function saveToDownloads(name, data) {
  fs.mkdirSync(DOWNLOADS, { recursive: true })
  const file = freePath(DOWNLOADS, safeName(name))
  fs.writeFileSync(file, data)
  return file
}

/** Show the file in Finder/Explorer, or open it with its default app. */
function reveal(file, open = false) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', open ? [file] : ['-R', file]]
      : process.platform === 'win32'
        ? open
          ? ['cmd', ['/c', 'start', '', file]]
          : ['explorer', [`/select,${file}`]]
        : ['xdg-open', [open ? file : path.dirname(file)]]
  execFile(cmd, args, () => {})
}

// Raw download (browser dev mode).
router.get('/:id', (req, res) => {
  const file = Files.get(req.params.id)
  if (!file) return res.status(404).json({ error: 'Dosya bulunamadı.' })
  res.setHeader('Content-Type', file.mime)
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`)
  res.end(file.data)
})

/** POST /api/files/:id/save { open?: boolean } → writes it to ~/Downloads, then reveals or opens it. */
router.post('/:id/save', (req, res, next) => {
  const file = Files.get(req.params.id)
  if (!file) return res.status(404).json({ error: 'Dosya bulunamadı.' })
  try {
    const saved = saveToDownloads(file.name, file.data)
    reveal(saved, Boolean(req.body?.open))
    res.json({ path: saved, name: path.basename(saved) })
  } catch (err) {
    next(err)
  }
})

/**
 * POST /api/files/export { messageId, format: 'pdf' | 'docx' | 'md' }
 * An answer as a document, saved to ~/Downloads and shown in Finder.
 */
router.post('/export', async (req, res, next) => {
  const { messageId, format } = req.body || {}
  const message = Messages.get(messageId)
  if (!message?.content?.trim()) return res.status(404).json({ error: 'Mesaj bulunamadı.' })
  if (!['pdf', 'docx', 'md'].includes(format)) return res.status(400).json({ error: 'Desteklenmeyen biçim.' })
  try {
    const title = Chats.get(message.chat_id)?.title || 'Atlas'
    // A file block's content is the document itself — unwrap it.
    const content = message.content.replace(/^ {0,3}(`{3,}|~{3,})[ \t]*file:.*\n([\s\S]*?)\n {0,3}\1[ \t]*$/gm, '$2')
    const file = await renderFile(`${title}.${format}`, content)
    const saved = saveToDownloads(file.name, file.data)
    reveal(saved)
    res.json({ path: saved, name: path.basename(saved) })
  } catch (err) {
    next(err)
  }
})

export default router
