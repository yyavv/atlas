import { Chats, Messages } from '../database/repositories.js'
import { chatOnce, runningModels } from '../providers/ollamaClient.js'
import { createProvider } from '../providers/index.js'
import { textWithFiles } from '../providers/content.js'

// Conversation compaction. The older part of a chat is replaced — for the
// model only — by a summary written by the model itself. The summary is a
// node in the message tree (role 'system', kind 'summary'), so the original
// messages stay visible, other branches are untouched, and undoing it just
// removes that node.

const KEEP_TURNS = 2 // most recent user turns kept word for word
const CHARS_PER_TOKEN = 3.5 // rough, for estimates and budgeting
const DEFAULT_CTX = 8192

export const isSummary = (m) => m?.role === 'system' && m?.kind === 'summary'
const isTurn = (m) =>
  (m.role === 'user' || m.role === 'assistant') && !(m.role === 'assistant' && !m.content?.trim())

export const estimateTokens = (text = '') => Math.ceil(text.length / CHARS_PER_TOKEN)

/**
 * What the model should see for a branch: the latest summary (if any) plus the
 * messages after the point it covers.
 * @returns {{ summary: string|null, messages: object[] }}
 */
export function conversationFor(path) {
  let idx = -1
  for (let i = path.length - 1; i >= 0; i--) {
    if (isSummary(path[i])) {
      idx = i
      break
    }
  }
  if (idx === -1) return { summary: null, messages: path.filter(isTurn) }
  const node = path[idx]
  const keepIdx = path.findIndex((m) => m.id === node.stats?.keepFrom)
  const kept = keepIdx !== -1 && keepIdx < idx ? path.slice(keepIdx, idx) : []
  return { summary: node.content, messages: [...kept, ...path.slice(idx + 1)].filter(isTurn) }
}

/** System-prompt block carrying the summary of the earlier conversation. */
export function summaryContext(summary) {
  return [
    'The earlier part of this conversation was condensed to save memory. Summary of it:',
    '<conversation_summary>',
    summary,
    '</conversation_summary>',
    'Continue the conversation naturally; treat this summary as things you already know.',
  ].join('\n')
}

const INSTRUCTIONS = `You are compressing a conversation so it can continue with limited memory.
Write a summary that lets the assistant carry on as if it remembered everything important:
- the user's goals, preferences and any instructions they gave
- key facts, numbers, names, decisions and conclusions
- code or text the conversation is still working on (verbatim, in fenced blocks, only if still relevant)
- open questions and next steps
Use short headings and bullet points. Be dense — no filler, no commentary about the summary itself.
Write in the same language as the conversation. Keep it under about 400 words.`

function transcript(messages, maxChars) {
  const lines = messages.map((m) => {
    let text = textWithFiles(m)
    if (text.length > 6000) text = `${text.slice(0, 6000)}\n[…]`
    return `${m.role === 'user' ? 'USER' : 'ASSISTANT'}: ${text}`
  })
  // Split into parts that fit the model's context.
  const parts = []
  let cur = ''
  for (const line of lines) {
    if (cur && cur.length + line.length > maxChars) {
      parts.push(cur)
      cur = ''
    }
    cur += (cur ? '\n\n' : '') + line
  }
  if (cur) parts.push(cur)
  return parts
}

const cleanOutput = (text) => text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()

async function generate(model, prompt, { options, keepAlive }) {
  if (model.provider === 'ollama') {
    return chatOnce({
      model: model.id,
      messages: [{ role: 'user', content: prompt }],
      // A summary doesn't need reasoning; gpt-oss can't switch it off.
      think: model.capabilities?.includes('thinking') ? (model.thinkLevels ? 'low' : false) : undefined,
      // Same num_ctx as the chat, so Ollama doesn't reload the model.
      options: { temperature: 0.2, num_predict: 1500, ...(options.num_ctx ? { num_ctx: options.num_ctx } : {}) },
      keepAlive,
      timeoutMs: 180000,
    })
  }
  const provider = createProvider(model.provider)
  const { text } = await provider.streamChat({
    model: model.id,
    messages: [{ role: 'user', content: prompt }],
    options: { temperature: 0.2, num_predict: 1500 },
  })
  return text
}

async function contextSize(model, options) {
  if (options.num_ctx) return options.num_ctx
  if (model.provider !== 'ollama') return model.contextWindow || DEFAULT_CTX
  const loaded = (await runningModels().catch(() => [])).find((r) => r.name === model.id)
  return loaded?.contextLength || DEFAULT_CTX
}

/**
 * Summarise the active branch of a chat and append the summary node.
 * @returns the summary message
 */
export async function compactChat(chatId, model, { options = {}, keepAlive } = {}) {
  const path = Messages.path(chatId)
  const leaf = path[path.length - 1]
  const { summary: previous, messages } = conversationFor(path)

  // Keep the last few user turns (and their answers) verbatim.
  let keepStart = messages.length
  let turns = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user' && ++turns === KEEP_TURNS) {
      keepStart = i
      break
    }
  }
  if (turns < KEEP_TURNS) keepStart = Math.max(0, messages.length - 2)
  const toSummarize = messages.slice(0, keepStart)
  const kept = messages.slice(keepStart)
  if (toSummarize.length < 2 && !previous) {
    const err = new Error('Sohbet sıkıştırılacak kadar uzun değil.')
    err.status = 422
    throw err
  }

  // Leave room for instructions, the running summary and the output.
  const ctx = await contextSize(model, options)
  const budget = Math.max(2000, (ctx - 2500) * CHARS_PER_TOKEN)

  // Fold the transcript into the summary part by part, so even a very long
  // chat never has to fit into the context at once.
  let summary = previous
  for (const part of transcript(toSummarize, budget)) {
    const prompt = [
      INSTRUCTIONS,
      summary ? `\nSummary of the conversation so far:\n<summary>\n${summary}\n</summary>\n\nUpdate it with the following continuation:` : '\nConversation:',
      `<conversation>\n${part}\n</conversation>`,
    ].join('\n')
    summary = cleanOutput(await generate(model, prompt, { options, keepAlive }))
    if (!summary) throw new Error('Model boş bir özet döndürdü.')
  }

  // Before: what the last answer actually used. After: summary + kept turns.
  const lastAnswer = [...path].reverse().find((m) => m.role === 'assistant' && m.input_tokens)
  const before =
    (lastAnswer ? lastAnswer.input_tokens + lastAnswer.output_tokens : 0) ||
    estimateTokens(messages.map(textWithFiles).join('\n'))
  const after = estimateTokens(summary) + estimateTokens(kept.map(textWithFiles).join('\n'))

  const node = Messages.create({
    chatId,
    parentId: leaf.id,
    role: 'system',
    kind: 'summary',
    content: summary,
    provider: model.provider,
    model: model.id,
    stats: {
      keepFrom: kept[0]?.id || null,
      summarized: toSummarize.length,
      beforeTokens: before,
      afterTokens: after,
    },
  })
  Chats.update(chatId, { active_leaf_id: node.id })
  return node
}

/** Undo a compaction: drop the summary node, keep everything after it. */
export function uncompact(chatId, summaryId) {
  const node = Messages.get(summaryId)
  if (!node || node.chat_id !== chatId || !isSummary(node)) return false
  const chat = Chats.get(chatId)
  const children = Messages.listByChat(chatId).filter((m) => m.parent_id === node.id)
  Messages.removeNode(node.id)
  if (chat.active_leaf_id === node.id) {
    Chats.update(chatId, { active_leaf_id: children.length ? Messages.latestLeaf(chatId, children.at(-1).id) : node.parent_id })
  }
  return true
}
