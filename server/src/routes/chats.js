import { Router } from 'express'
import { Chats, Messages } from '../database/repositories.js'
import { compactChat, uncompact } from '../chat/compact.js'
import { resolveModel } from '../providers/models.js'
import { sanitizeOptions } from '../chat/options.js'

const router = Router()

// List all chats (with first-user-message preview), or search.
router.get('/', (req, res) => {
  const q = req.query.q?.trim()
  res.json(q ? Chats.search(q) : Chats.list())
})

// Create a chat.
router.post('/', (req, res) => {
  const { title, model, provider, system_prompt, collection_id } = req.body || {}
  res.status(201).json(
    Chats.create({ title, model, provider, systemPrompt: system_prompt, collectionId: collection_id })
  )
})

// Get one chat with the messages of its active branch.
router.get('/:id', (req, res) => {
  const chat = Chats.get(req.params.id)
  if (!chat) return res.status(404).json({ error: 'Chat not found' })
  res.json({ ...chat, messages: Messages.path(chat.id) })
})

// Show another branch: jump to the newest end of the branch through messageId.
router.post('/:id/branch', (req, res) => {
  const chat = Chats.get(req.params.id)
  const target = Messages.get(req.body?.messageId)
  if (!chat || !target || target.chat_id !== chat.id) {
    return res.status(404).json({ error: 'Message not found' })
  }
  const leaf = Messages.latestLeaf(chat.id, target.id)
  Chats.update(chat.id, { active_leaf_id: leaf })
  res.json({ messages: Messages.path(chat.id) })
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

// Summarise the older part of the active branch (see chat/compact.js).
router.post('/:id/compact', async (req, res, next) => {
  const chat = Chats.get(req.params.id)
  if (!chat) return res.status(404).json({ error: 'Chat not found' })
  const { model: modelKey, options, keepAlive } = req.body || {}
  const model = await resolveModel(modelKey || `${chat.provider}/${chat.model}`)
  if (!model) return res.status(400).json({ error: 'Model bulunamadı.' })
  try {
    const summary = await compactChat(chat.id, model, {
      options: sanitizeOptions(options),
      keepAlive: typeof keepAlive === 'string' && keepAlive.trim() ? keepAlive.trim() : undefined,
    })
    res.json({ summary, messages: Messages.path(chat.id) })
  } catch (err) {
    if (err.status === 422) return res.status(422).json({ error: err.message })
    if (err.code === 'OLLAMA_OFFLINE') return res.status(503).json({ error: "Ollama'ya bağlanılamadı." })
    next(err)
  }
})

router.post('/:id/uncompact', (req, res) => {
  const chat = Chats.get(req.params.id)
  if (!chat) return res.status(404).json({ error: 'Chat not found' })
  uncompact(chat.id, req.body?.summaryId)
  res.json({ messages: Messages.path(chat.id) })
})

export default router
