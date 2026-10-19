import { nanoid } from 'nanoid'
import { getDb } from './db.js'

const now = () => Date.now()

const JSON_COLUMNS = ['attachments', 'stats']

function parseJson(value) {
  if (value == null) return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

// Decode JSON-encoded columns on the way out of the database.
function hydrate(row) {
  if (!row) return row
  for (const col of JSON_COLUMNS) if (col in row) row[col] = parseJson(row[col])
  return row
}

/* ----------------------------- Chats ----------------------------- */

export const Chats = {
  list() {
    return getDb()
      .prepare(
        `SELECT c.*,
                (SELECT content FROM messages m
                  WHERE m.chat_id = c.id AND m.role = 'user'
                  ORDER BY m.created_at ASC LIMIT 1) AS preview
           FROM chats c
          ORDER BY c.pinned DESC, c.updated_at DESC`
      )
      .all()
  },

  get(id) {
    return getDb().prepare(`SELECT * FROM chats WHERE id = ?`).get(id)
  },

  create({ title = 'New chat', model = null, provider = null, systemPrompt = null } = {}) {
    const id = nanoid()
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO chats (id, title, model, provider, system_prompt, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, title, model, provider, systemPrompt || null, ts, ts)
    return this.get(id)
  },

  update(id, fields) {
    const allowed = ['title', 'model', 'provider', 'pinned', 'system_prompt']
    const keys = Object.keys(fields).filter((k) => allowed.includes(k))
    if (keys.length === 0) return this.get(id)
    const set = keys.map((k) => `${k} = @${k}`).join(', ')
    getDb()
      .prepare(`UPDATE chats SET ${set}, updated_at = @updated_at WHERE id = @id`)
      .run({ ...fields, id, updated_at: now() })
    return this.get(id)
  },

  touch(id) {
    getDb().prepare(`UPDATE chats SET updated_at = ? WHERE id = ?`).run(now(), id)
  },

  remove(id) {
    getDb().prepare(`DELETE FROM chats WHERE id = ?`).run(id)
  },

  search(query) {
    const q = `%${query}%`
    return getDb()
      .prepare(
        `SELECT DISTINCT c.*
           FROM chats c
           LEFT JOIN messages m ON m.chat_id = c.id
          WHERE c.title LIKE ? OR m.content LIKE ?
          ORDER BY c.pinned DESC, c.updated_at DESC`
      )
      .all(q, q)
  },
}

/* ---------------------------- Messages ---------------------------- */

export const Messages = {
  listByChat(chatId) {
    return getDb()
      .prepare(`SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC`)
      .all(chatId)
      .map(hydrate)
  },

  get(id) {
    return hydrate(getDb().prepare(`SELECT * FROM messages WHERE id = ?`).get(id))
  },

  create({
    chatId,
    role,
    content = '',
    thinking = null,
    attachments = null,
    provider = null,
    model = null,
    inputTokens = 0,
    outputTokens = 0,
    cost = 0,
    error = null,
  }) {
    const id = nanoid()
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO messages
           (id, chat_id, role, content, thinking, attachments, provider, model,
            input_tokens, output_tokens, cost, error, created_at)
         VALUES (@id, @chatId, @role, @content, @thinking, @attachments, @provider, @model,
                 @inputTokens, @outputTokens, @cost, @error, @ts)`
      )
      .run({
        id,
        chatId,
        role,
        content,
        thinking,
        attachments: attachments?.length ? JSON.stringify(attachments) : null,
        provider,
        model,
        inputTokens,
        outputTokens,
        cost,
        error,
        ts,
      })
    Chats.touch(chatId)
    return this.get(id)
  },

  update(id, fields) {
    const map = {
      content: 'content',
      thinking: 'thinking',
      stats: 'stats',
      provider: 'provider',
      model: 'model',
      inputTokens: 'input_tokens',
      outputTokens: 'output_tokens',
      cost: 'cost',
      error: 'error',
    }
    const set = []
    const params = { id }
    for (const [key, col] of Object.entries(map)) {
      if (key in fields) {
        set.push(`${col} = @${key}`)
        params[key] = JSON_COLUMNS.includes(col) ? JSON.stringify(fields[key]) : fields[key]
      }
    }
    if (set.length === 0) return this.get(id)
    getDb().prepare(`UPDATE messages SET ${set.join(', ')} WHERE id = @id`).run(params)
    return this.get(id)
  },

  remove(id) {
    getDb().prepare(`DELETE FROM messages WHERE id = ?`).run(id)
  },

  // Delete a message and everything that came after it in the chat
  // (used by edit + regenerate).
  removeFrom(chatId, createdAt) {
    getDb()
      .prepare(`DELETE FROM messages WHERE chat_id = ? AND created_at >= ?`)
      .run(chatId, createdAt)
  },
}

/* ---------------------------- Settings ---------------------------- */

export const Settings = {
  all() {
    const rows = getDb().prepare(`SELECT key, value FROM settings`).all()
    const out = {}
    for (const r of rows) {
      try {
        out[r.key] = JSON.parse(r.value)
      } catch {
        out[r.key] = r.value
      }
    }
    return out
  },

  get(key, fallback = null) {
    const row = getDb().prepare(`SELECT value FROM settings WHERE key = ?`).get(key)
    if (!row) return fallback
    try {
      return JSON.parse(row.value)
    } catch {
      return row.value
    }
  },

  set(key, value) {
    getDb()
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(key, JSON.stringify(value))
    return value
  },
}

/* ---------------------------- API keys ---------------------------- */

export const ApiKeys = {
  // Returns provider -> boolean (whether a key is set). Never leaks the key.
  status() {
    const rows = getDb().prepare(`SELECT provider FROM api_keys`).all()
    const out = {}
    for (const r of rows) out[r.provider] = true
    return out
  },

  getKey(provider) {
    const row = getDb().prepare(`SELECT key FROM api_keys WHERE provider = ?`).get(provider)
    return row?.key || null
  },

  set(provider, key) {
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO api_keys (provider, key, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(provider) DO UPDATE SET key = excluded.key, updated_at = excluded.updated_at`
      )
      .run(provider, key, ts, ts)
  },

  remove(provider) {
    getDb().prepare(`DELETE FROM api_keys WHERE provider = ?`).run(provider)
  },
}

/* --------------------------- Usage stats -------------------------- */

export const Usage = {
  record({ provider, model, inputTokens = 0, outputTokens = 0, cost = 0 }) {
    const day = new Date().toISOString().slice(0, 10)
    getDb()
      .prepare(
        `INSERT INTO usage_stats (day, provider, model, input_tokens, output_tokens, cost)
         VALUES (@day, @provider, @model, @inputTokens, @outputTokens, @cost)
         ON CONFLICT(day, provider, model) DO UPDATE SET
           input_tokens = input_tokens + excluded.input_tokens,
           output_tokens = output_tokens + excluded.output_tokens,
           cost = cost + excluded.cost`
      )
      .run({ day, provider, model, inputTokens, outputTokens, cost })
  },

  summary() {
    const totals = getDb()
      .prepare(
        `SELECT COALESCE(SUM(input_tokens),0) AS input_tokens,
                COALESCE(SUM(output_tokens),0) AS output_tokens,
                COALESCE(SUM(cost),0) AS cost
           FROM usage_stats`
      )
      .get()
    const byModel = getDb()
      .prepare(
        `SELECT provider, model,
                SUM(input_tokens) AS input_tokens,
                SUM(output_tokens) AS output_tokens,
                SUM(cost) AS cost
           FROM usage_stats
          GROUP BY provider, model
          ORDER BY cost DESC`
      )
      .all()
    return { totals, byModel }
  },
}
