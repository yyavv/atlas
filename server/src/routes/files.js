import { Router } from 'express'
import { extractPdfPages, pagesToText, ExtractError } from '../documents/extract.js'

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

export default router
