import { Router } from 'express'
import { Settings, ApiKeys, Usage } from '../database/repositories.js'
import { buildCatalog } from '../providers/models.js'
import { listProviders, providerAvailability } from '../providers/index.js'
import { clearShowCache } from '../providers/ollamaClient.js'

const router = Router()

// Catalog of models + providers + which providers are usable right now.
router.get('/catalog', async (req, res, next) => {
  try {
    const { models, embedModels, running, ollama, defaultModel } = await buildCatalog()
    res.json({
      models,
      embedModels,
      running,
      ollama,
      providers: listProviders(),
      defaultModel,
      keys: providerAvailability(),
    })
  } catch (err) {
    next(err)
  }
})

/* ---- generic key/value settings ---- */
router.get('/', (req, res) => res.json(Settings.all()))

router.put('/:key', (req, res) => {
  const value = req.body?.value
  if (req.params.key === 'ollamaUrl') clearShowCache()
  res.json({ key: req.params.key, value: Settings.set(req.params.key, value) })
})

/* ---- API keys (write-only; never returned) ---- */
router.get('/keys', (req, res) => res.json(providerAvailability()))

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
