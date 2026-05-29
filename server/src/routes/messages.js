import { Router } from 'express'
import { Messages } from '../database/repositories.js'

const router = Router()

// Edit a message's content in place (no regeneration).
router.patch('/:id', (req, res) => {
  const msg = Messages.get(req.params.id)
  if (!msg) return res.status(404).json({ error: 'Message not found' })
  res.json(Messages.update(req.params.id, { content: req.body?.content ?? msg.content }))
})

// Delete a single message.
router.delete('/:id', (req, res) => {
  Messages.remove(req.params.id)
  res.status(204).end()
})

export default router
