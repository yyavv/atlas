import { Router } from 'express'
import { Memories } from '../database/repositories.js'
import { MAX_MEMORIES, undoMemory } from '../chat/memory.js'

const router = Router()

const contentOf = (req) => String(req.body?.content || '').replace(/\s+/g, ' ').trim().slice(0, 500)

router.get('/', (req, res) => res.json({ memories: Memories.list(), max: MAX_MEMORIES }))

router.post('/', (req, res) => {
  const content = contentOf(req)
  if (!content) return res.status(400).json({ error: 'Boş bir anı eklenemez.' })
  if (Memories.count() >= MAX_MEMORIES) {
    return res.status(409).json({ error: `Bellek dolu (en fazla ${MAX_MEMORIES}). Önce eskileri silin.` })
  }
  res.status(201).json(Memories.create({ content, source: 'user' }))
})

router.patch('/:id', (req, res) => {
  const content = contentOf(req)
  if (!content) return res.status(400).json({ error: 'Boş bir anı kaydedilemez.' })
  if (!Memories.get(req.params.id)) return res.status(404).json({ error: 'Bulunamadı.' })
  res.json(Memories.update(req.params.id, { content }))
})

router.delete('/:id', (req, res) => {
  Memories.remove(req.params.id)
  res.status(204).end()
})

router.delete('/', (req, res) => {
  Memories.clear()
  res.status(204).end()
})

// Revert what an answer added/changed/forgot.
router.post('/undo/:messageId', (req, res) => {
  if (!undoMemory(req.params.messageId)) return res.status(404).json({ error: 'Geri alınacak değişiklik yok.' })
  res.json({ memories: Memories.list() })
})

export default router
