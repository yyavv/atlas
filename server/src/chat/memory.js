import { Memories, Messages, Settings } from '../database/repositories.js'
import { chatOnce } from '../providers/ollamaClient.js'
import { createProvider } from '../providers/index.js'

// Long-term memory: a short list of facts about the user that every chat sees
// in its system prompt. After an answer, the model looks at the user's message
// and decides — strictly — whether anything is worth keeping. Most messages
// aren't, which keeps the list small and the prompt cheap.

export const MAX_MEMORIES = 100
const MAX_LENGTH = 280
const CONTEXT_CHARS = 3000

// "bunu hatırla", "unutma", "aklında tut", "remember that…", "forget…"
const EXPLICIT = /hat[ıi]rla|unutma|unut\b|unut[ -]|ak[ıi]l[ıi]nda (tut|bulunsun)|not (et|al)|bilmeni isterim|bilmeni istiyorum|remember|forget|keep in mind/i
const FORGET = /unut(?!ma)|sil|forget|kald[ıi]r/i

/** 'auto' | 'explicit' | 'off' */
export const memoryMode = () => {
  const mode = Settings.get('memory', 'auto')
  return ['auto', 'explicit', 'off'].includes(mode) ? mode : 'auto'
}

/** System-prompt block with what's remembered (newest first if it must be cut). */
export function memoryContext() {
  if (memoryMode() === 'off') return ''
  const lines = []
  let size = 0
  for (const m of Memories.list().reverse()) {
    size += m.content.length + 3
    if (size > CONTEXT_CHARS) break
    lines.unshift(`- ${m.content}`)
  }
  // Without this the model tends to claim it can't remember anything.
  const ability =
    'You have a long-term memory across conversations: when the user asks you to remember or forget something, the app stores or removes it automatically after your reply — just acknowledge it briefly.'
  if (!lines.length) return ability
  return [
    ability,
    'Things you remember about the user from earlier conversations. Use them when they are relevant; do not list them or bring them up unprompted.',
    '<user_memory>',
    ...lines,
    '</user_memory>',
  ].join('\n')
}

const SCHEMA = {
  type: 'object',
  properties: {
    add: { type: 'array', items: { type: 'string' } },
    update: {
      type: 'array',
      items: {
        type: 'object',
        properties: { n: { type: 'integer' }, content: { type: 'string' } },
        required: ['n', 'content'],
      },
    },
    forget: { type: 'array', items: { type: 'integer' } },
  },
  required: ['add', 'update', 'forget'],
}

function buildPrompt({ existing, userText, answer, explicitOnly }) {
  const list = existing.length ? existing.map((m, i) => `${i + 1}. ${m.content}`).join('\n') : '(empty)'
  return `You maintain a small long-term memory about the user for a chat assistant.
Look at the user's latest message and decide whether anything in it should be remembered for future conversations.

${
  explicitOnly
    ? 'Only save what the user explicitly asks you to remember. Ignore everything else.'
    : `Save only:
- things the user explicitly asks you to remember
- durable facts about the user that will matter in other, unrelated conversations: name, job, where they live, family or pets, long-running projects, the tools and languages they use, lasting preferences about how you should answer
Do NOT save: questions, one-off tasks or requests, temporary situations, general knowledge, contents of documents or code, anything the assistant said, guesses, or anything already in memory.`
}
Most messages contain nothing worth saving — then return empty lists. Fewer, better memories beat many.

If the message changes or corrects an existing memory, put it in "update" with that memory's number instead of adding a new one.
Use "forget" (memory numbers) only when the user explicitly asks you to forget something. If they want only part of a memory forgotten, "update" it to the part that remains instead (e.g. memory "The user uses Go and Postgres." + "forget that I use Go" → update to "The user uses Postgres.").
Write each memory as one short sentence that makes sense on its own and names the user as its subject, in the user's language (e.g. "Kullanıcının adı Deniz.", "Kullanıcı İzmir'de yaşıyor.", "The user prefers concise answers.").

Current memory:
${list}

User's latest message:
<message>
${userText.slice(0, 2500)}
</message>

Assistant's reply, for context only:
<reply>
${answer.slice(0, 600)}
</reply>

Reply with JSON only: {"add": [], "update": [{"n": 1, "content": ""}], "forget": []}`
}

async function generate(model, prompt, { options = {}, keepAlive }) {
  if (model.provider === 'ollama') {
    return chatOnce({
      model: model.id,
      messages: [{ role: 'user', content: prompt }],
      think: model.capabilities?.includes('thinking') ? (model.thinkLevels ? 'low' : false) : undefined,
      format: SCHEMA,
      // Same num_ctx as the chat, so Ollama doesn't reload the model.
      options: { temperature: 0, num_predict: 400, ...(options.num_ctx ? { num_ctx: options.num_ctx } : {}) },
      keepAlive,
      timeoutMs: 60000,
    })
  }
  const { text } = await createProvider(model.provider).streamChat({
    model: model.id,
    messages: [{ role: 'user', content: prompt }],
    options: { temperature: 0, num_predict: 400 },
  })
  return text
}

function parse(raw = '') {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/gi, '')
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

const clean = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/^[-•*\d.\s]+/, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim()
    .slice(0, MAX_LENGTH)
const same = (a, b) => a.toLowerCase().replace(/[.!\s]+$/, '') === b.toLowerCase().replace(/[.!\s]+$/, '')

/**
 * Let the model update the memory after an exchange.
 * @returns {null | { added, updated, forgotten, full }} — null when nothing changed
 */
export async function rememberFrom({ model, chatId, userText, answer, options, keepAlive }) {
  const mode = memoryMode()
  const text = (userText || '').trim()
  if (mode === 'off' || text.length < 8) return null
  const explicit = EXPLICIT.test(text)
  if (mode === 'explicit' && !explicit) return null

  const existing = Memories.list()
  const result = parse(
    await generate(model, buildPrompt({ existing, userText: text, answer, explicitOnly: mode === 'explicit' }), {
      options,
      keepAlive,
    }),
  )
  if (!result) return null

  const changes = { added: [], updated: [], forgotten: [], full: false }
  const at = (n) => existing[Number(n) - 1]

  // Forgetting only on request — a model shouldn't drop memories on its own.
  if (explicit && FORGET.test(text)) {
    for (const n of new Set(result.forget || [])) {
      const m = at(n)
      if (m && Memories.remove(m.id)) changes.forgotten.push({ id: m.id, content: m.content, source: m.source })
    }
  }
  const gone = new Set(changes.forgotten.map((m) => m.id))

  for (const u of result.update || []) {
    const m = at(u?.n)
    const content = clean(u?.content)
    if (!m || gone.has(m.id) || !content || same(content, m.content)) continue
    if (changes.updated.some((x) => x.id === m.id)) continue
    Memories.update(m.id, { content })
    changes.updated.push({ id: m.id, content, previous: m.content })
  }

  const known = () => Memories.list().map((m) => m.content)
  for (const raw of result.add || []) {
    const content = clean(raw)
    if (content.length < 3 || known().some((k) => same(k, content))) continue
    if (Memories.count() >= MAX_MEMORIES) {
      changes.full = true
      break
    }
    const m = Memories.create({ content, source: explicit ? 'user' : 'auto', chatId })
    changes.added.push({ id: m.id, content })
  }

  const changed = changes.added.length || changes.updated.length || changes.forgotten.length
  return changed || changes.full ? changes : null
}

/** Revert the memory changes recorded on an assistant message. */
export function undoMemory(messageId) {
  const message = Messages.get(messageId)
  const changes = message?.stats?.memory
  if (!changes || changes.undone) return false
  for (const m of changes.added || []) Memories.remove(m.id)
  for (const m of changes.updated || []) if (Memories.get(m.id)) Memories.update(m.id, { content: m.previous })
  for (const m of changes.forgotten || []) Memories.create({ content: m.content, source: m.source || 'user' })
  Messages.update(messageId, { stats: { ...message.stats, memory: { ...changes, undone: true } } })
  return true
}
