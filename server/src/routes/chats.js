import { Router } from 'express'
import { Chats, Messages } from '../database/repositories.js'

const router = Router()

// List all chats (with first-user-message preview), or search.
router.get('/', (req, res) => {
  const q = req.query.q?.trim()
  res.json(q ? Chats.search(q) : Chats.list())
})

// Create a chat.
router.post('/', (req, res) => {
  const { title, model, provider, system_prompt } = req.body || {}
  res.status(201).json(Chats.create({ title, model, provider, systemPrompt: system_prompt }))
})

// Get one chat with its messages.
router.get('/:id', (req, res) => {
  const chat = Chats.get(req.params.id)
  if (!chat) return res.status(404).json({ error: 'Chat not found' })
  res.json({ ...chat, messages: Messages.listByChat(chat.id) })
})

// Update a chat (rename, pin, change model).
router.patch('/:id', (req, res) => {
  const chat = Chats.get(req.params.id)
  if (!chat) return res.status(404).json({ error: 'Chat not found' })
  res.json(Chats.update(req.params.id, req.body || {}))
})

// Delete a chat (messages cascade).
router.delete('/:id', (req, res) => {
  Chats.remove(req.params.id)
  res.status(204).end()
})

export default router
