import { Router } from 'express'
import * as ollama from '../providers/ollamaClient.js'

const router = Router()

// Express 4 doesn't forward rejected promises to the error handler.
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next)

// Map Ollama connectivity failures to 503 so the UI can show "offline".
function fail(res, err) {
  const status = err.code === 'OLLAMA_OFFLINE' ? 503 : err.status || 500
  res.status(status).json({ error: err.message, code: err.code || null })
}

router.get(
  '/status',
  ah(async (req, res) => {
    try {
      const v = await ollama.version()
      res.json({ online: true, version: v, url: ollama.ollamaBaseUrl() })
    } catch (err) {
      res.json({ online: false, version: null, url: ollama.ollamaBaseUrl(), error: err.message })
    }
  }),
)

router.get(
  '/models',
  ah(async (req, res) => {
    try {
      res.json(await ollama.listModels())
    } catch (err) {
      fail(res, err)
    }
  }),
)

router.get(
  '/ps',
  ah(async (req, res) => {
    try {
      res.json(await ollama.runningModels())
    } catch (err) {
      fail(res, err)
    }
  }),
)

// Model names contain "/" and ":", so they travel as a query param / body.
router.get(
  '/show',
  ah(async (req, res) => {
    const name = String(req.query.name || '')
    if (!name) return res.status(400).json({ error: 'Missing name' })
    try {
      res.json(await ollama.showModel(name))
    } catch (err) {
      fail(res, err)
    }
  }),
)

router.post(
  '/unload',
  ah(async (req, res) => {
    const name = req.body?.name
    if (!name) return res.status(400).json({ error: 'Missing name' })
    try {
      await ollama.unloadModel(name)
      res.json({ ok: true })
    } catch (err) {
      fail(res, err)
    }
  }),
)

router.delete(
  '/models',
  ah(async (req, res) => {
    const name = req.body?.name || req.query.name
    if (!name) return res.status(400).json({ error: 'Missing name' })
    try {
      await ollama.deleteModel(name)
      res.status(204).end()
    } catch (err) {
      fail(res, err)
    }
  }),
)

// Stream pull progress back to the client as NDJSON, one status per line.
router.post(
  '/pull',
  ah(async (req, res) => {
    const name = String(req.body?.name || '').trim()
    if (!name) return res.status(400).json({ error: 'Missing name' })

    const controller = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })

    let upstream
    try {
      upstream = await ollama.pullModel(name, controller.signal)
    } catch (err) {
      return fail(res, err)
    }

    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    })
    try {
      for await (const line of ollama.readNdjson(upstream)) {
        res.write(JSON.stringify(line) + '\n')
      }
      ollama.clearShowCache()
    } catch (err) {
      if (!controller.signal.aborted) res.write(JSON.stringify({ error: err.message }) + '\n')
    } finally {
      res.end()
    }
  }),
)

export default router
