import { Router } from 'express'
import { Chats, Messages } from '../database/repositories.js'

const router = Router()

// Edit a message's content in place (no regeneration).
router.patch('/:id', (req, res) => {
  const msg = Messages.get(req.params.id)
  if (!msg) return res.status(404).json({ error: 'Message not found' })
  res.json(Messages.update(req.params.id, { content: req.body?.content ?? msg.content }))
})

// Delete a message together with every reply branching off it, then show
// the nearest remaining branch. Returns the chat's new active path.
router.delete('/:id', (req, res) => {
  const msg = Messages.get(req.params.id)
  if (!msg) return res.status(204).end()
  const chat = Chats.get(msg.chat_id)
  Messages.removeSubtree(msg.id)

  const siblings = Messages.listByChat(msg.chat_id).filter((m) => m.parent_id === msg.parent_id)
  const anchor = siblings.length ? siblings[siblings.length - 1].id : msg.parent_id
  Chats.update(msg.chat_id, {
    active_leaf_id: anchor ? Messages.latestLeaf(msg.chat_id, anchor) : null,
  })
  res.json({ messages: chat ? Messages.path(msg.chat_id) : [] })
})

export default router
