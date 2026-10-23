import { nanoid } from 'nanoid'
import { getDb } from './db.js'

const now = () => Date.now()

const JSON_COLUMNS = ['attachments', 'stats', 'sources', 'files']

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

  create({
    title = 'New chat',
    model = null,
    provider = null,
    systemPrompt = null,
    collectionId = null,
  } = {}) {
    const id = nanoid()
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO chats (id, title, model, provider, system_prompt, collection_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, title, model, provider, systemPrompt || null, collectionId || null, ts, ts)
    return this.get(id)
  },

  update(id, fields) {
    const allowed = [
      'title',
      'model',
      'provider',
      'pinned',
      'system_prompt',
      'active_leaf_id',
      'collection_id',
    ]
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
    kind = null,
    content = '',
    thinking = null,
    attachments = null,
    parentId = null,
    provider = null,
    model = null,
    inputTokens = 0,
    outputTokens = 0,
    cost = 0,
    error = null,
    stats = null,
  }) {
    const id = nanoid()
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO messages
           (id, chat_id, parent_id, role, kind, content, thinking, attachments, provider, model,
            input_tokens, output_tokens, cost, error, stats, created_at)
         VALUES (@id, @chatId, @parentId, @role, @kind, @content, @thinking, @attachments, @provider, @model,
                 @inputTokens, @outputTokens, @cost, @error, @stats, @ts)`
      )
      .run({
        id,
        chatId,
        parentId,
        role,
        kind,
        content,
        thinking,
        attachments: attachments?.length ? JSON.stringify(attachments) : null,
        provider,
        model,
        inputTokens,
        outputTokens,
        cost,
        error,
        stats: stats ? JSON.stringify(stats) : null,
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
      sources: 'sources',
      files: 'files',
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

  /* ----- conversation tree -----
   * Messages form a tree through parent_id: editing a message or
   * regenerating an answer adds a sibling instead of overwriting. The chat's
   * active_leaf_id picks which branch is shown. */

  // Children grouped by parent ("" = top level), oldest first.
  _children(all) {
    const children = new Map()
    for (const m of all) {
      const key = m.parent_id || ''
      if (!children.has(key)) children.set(key, [])
      children.get(key).push(m)
    }
    return children
  },

  /** Root → leaf list of messages, each annotated with its sibling branch info. */
  pathTo(chatId, leafId) {
    const all = this.listByChat(chatId)
    if (all.length === 0) return []
    const byId = new Map(all.map((m) => [m.id, m]))
    let node = byId.get(leafId) || all[all.length - 1]
    const path = []
    while (node) {
      path.push(node)
      node = node.parent_id ? byId.get(node.parent_id) : null
    }
    path.reverse()
    const children = this._children(all)
    return path.map((m) => {
      const siblings = children.get(m.parent_id || '') || [m]
      return {
        ...m,
        branch: { index: siblings.findIndex((s) => s.id === m.id), siblings: siblings.map((s) => s.id) },
      }
    })
  },

  path(chatId) {
    return this.pathTo(chatId, Chats.get(chatId)?.active_leaf_id)
  },

  /** Follow the newest child down from a message to the end of its branch. */
  latestLeaf(chatId, fromId) {
    const children = this._children(this.listByChat(chatId))
    let id = fromId
    for (;;) {
      const kids = children.get(id)
      if (!kids?.length) return id
      id = kids[kids.length - 1].id
    }
  },

  /** Remove one node but keep its replies, re-attached to its parent. */
  removeNode(id) {
    const msg = this.get(id)
    if (!msg) return
    const db = getDb()
    db.transaction(() => {
      db.prepare(`UPDATE messages SET parent_id = ? WHERE parent_id = ?`).run(msg.parent_id, id)
      db.prepare(`DELETE FROM messages WHERE id = ?`).run(id)
    })()
  },

  /** Delete a message and every reply that branches off it. */
  removeSubtree(id) {
    getDb()
      .prepare(
        `WITH RECURSIVE sub(id) AS (
           SELECT id FROM messages WHERE id = ?
           UNION ALL
           SELECT m.id FROM messages m JOIN sub ON m.parent_id = sub.id
         )
         DELETE FROM messages WHERE id IN (SELECT id FROM sub)`
      )
      .run(id)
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

/* ------------------------ Knowledge base ------------------------- */

export const Collections = {
  list() {
    return getDb()
      .prepare(
        `SELECT c.*,
                COUNT(d.id) AS document_count,
                COALESCE(SUM(d.chunk_count), 0) AS chunk_count,
                COALESCE(SUM(d.status IN ('pending','processing')), 0) AS processing_count
           FROM collections c
           LEFT JOIN documents d ON d.collection_id = c.id
          GROUP BY c.id
          ORDER BY c.updated_at DESC`
      )
      .all()
  },

  get(id) {
    return getDb().prepare(`SELECT * FROM collections WHERE id = ?`).get(id)
  },

  create({ name, description = null, embedModel }) {
    const id = nanoid()
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO collections (id, name, description, embed_model, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, name, description, embedModel, ts, ts)
    return this.get(id)
  },

  update(id, { name, description }) {
    getDb()
      .prepare(
        `UPDATE collections SET name = COALESCE(?, name), description = COALESCE(?, description),
                updated_at = ? WHERE id = ?`
      )
      .run(name ?? null, description ?? null, now(), id)
    return this.get(id)
  },

  touch(id) {
    getDb().prepare(`UPDATE collections SET updated_at = ? WHERE id = ?`).run(now(), id)
  },

  remove(id) {
    const db = getDb()
    db.transaction(() => {
      db.prepare(`UPDATE chats SET collection_id = NULL WHERE collection_id = ?`).run(id)
      db.prepare(`DELETE FROM collections WHERE id = ?`).run(id)
    })()
  },
}

export const Documents = {
  listByCollection(collectionId) {
    return getDb()
      .prepare(`SELECT * FROM documents WHERE collection_id = ? ORDER BY created_at DESC`)
      .all(collectionId)
  },

  get(id) {
    return getDb().prepare(`SELECT * FROM documents WHERE id = ?`).get(id)
  },

  create({ collectionId, name, kind, size = 0, pages = null, chars = 0 }) {
    const id = nanoid()
    getDb()
      .prepare(
        `INSERT INTO documents (id, collection_id, name, kind, size, pages, chars, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, collectionId, name, kind, size, pages, chars, now())
    Collections.touch(collectionId)
    return this.get(id)
  },

  setStatus(id, status, { progress, error = null, chunkCount } = {}) {
    getDb()
      .prepare(
        `UPDATE documents SET status = ?, error = ?,
                progress = COALESCE(?, progress), chunk_count = COALESCE(?, chunk_count)
          WHERE id = ?`
      )
      .run(status, error, progress ?? null, chunkCount ?? null, id)
  },

  remove(id) {
    getDb().prepare(`DELETE FROM documents WHERE id = ?`).run(id)
  },
}

export const Chunks = {
  insertMany(documentId, chunks) {
    const db = getDb()
    const stmt = db.prepare(
      `INSERT INTO chunks (document_id, idx, page, text, embedding) VALUES (?, ?, ?, ?, ?)`
    )
    db.transaction(() => {
      for (const c of chunks) stmt.run(documentId, c.idx, c.page, c.text, c.embedding)
    })()
  },

  /** All chunks of ready documents in a collection (for vector search). */
  forCollection(collectionId) {
    return getDb()
      .prepare(
        `SELECT ch.id, ch.document_id, ch.idx, ch.page, ch.text, ch.embedding, d.name AS document_name
           FROM chunks ch
           JOIN documents d ON d.id = ch.document_id
          WHERE d.collection_id = ? AND d.status = 'ready'`
      )
      .all(collectionId)
  },
}

/* ---------------------------- Memories ---------------------------- */

export const Memories = {
  list() {
    return getDb().prepare(`SELECT * FROM memories ORDER BY created_at ASC`).all()
  },

  get(id) {
    return getDb().prepare(`SELECT * FROM memories WHERE id = ?`).get(id)
  },

  count() {
    return getDb().prepare(`SELECT COUNT(*) AS n FROM memories`).get().n
  },

  create({ content, source = 'user', chatId = null }) {
    const id = nanoid()
    const ts = now()
    getDb()
      .prepare(
        `INSERT INTO memories (id, content, source, chat_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, content, source, chatId, ts, ts)
    return this.get(id)
  },

  update(id, { content }) {
    getDb().prepare(`UPDATE memories SET content = ?, updated_at = ? WHERE id = ?`).run(content, now(), id)
    return this.get(id)
  },

  remove(id) {
    return getDb().prepare(`DELETE FROM memories WHERE id = ?`).run(id).changes > 0
  },

  clear() {
    getDb().prepare(`DELETE FROM memories`).run()
  },
}

/* ------------------------------ Files ------------------------------ */

export const Files = {
  get(id) {
    return getDb().prepare(`SELECT * FROM files WHERE id = ?`).get(id)
  },

  create({ chatId, messageId = null, name, mime, data }) {
    const id = nanoid()
    getDb()
      .prepare(
        `INSERT INTO files (id, chat_id, message_id, name, mime, size, data, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, chatId, messageId, name, mime, data.length, data, now())
    return { id, name, mime, size: data.length }
  },
}
