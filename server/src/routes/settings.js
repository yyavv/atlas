import { Router } from 'express'
import { Settings, ApiKeys, Usage } from '../database/repositories.js'
import { MODELS, defaultModel } from '../providers/models.js'
import { listProviders } from '../providers/index.js'

const router = Router()

// Catalog of models + providers + which providers have keys configured.
router.get('/catalog', (req, res) => {
  res.json({
    models: MODELS,
    providers: listProviders(),
    defaultModel: defaultModel().id,
    keys: ApiKeys.status(),
  })
})

/* ---- generic key/value settings ---- */
router.get('/', (req, res) => res.json(Settings.all()))

router.put('/:key', (req, res) => {
  const value = req.body?.value
  res.json({ key: req.params.key, value: Settings.set(req.params.key, value) })
})

/* ---- API keys (write-only; never returned) ---- */
router.get('/keys', (req, res) => res.json(ApiKeys.status()))

router.put('/keys/:provider', (req, res) => {
  const key = req.body?.key?.trim()
  if (!key) return res.status(400).json({ error: 'Missing key' })
  ApiKeys.set(req.params.provider, key)
  res.json({ provider: req.params.provider, configured: true })
})

router.delete('/keys/:provider', (req, res) => {
  ApiKeys.remove(req.params.provider)
  res.status(204).end()
})

/* ---- usage stats ---- */
router.get('/usage', (req, res) => res.json(Usage.summary()))

export default router
