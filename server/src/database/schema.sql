-- Atlas Chat — local SQLite schema
-- Designed to be simple but extensible (folders, tags, attachments later).

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS chats (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL DEFAULT 'New chat',
  model       TEXT,
  provider    TEXT,
  pinned      INTEGER NOT NULL DEFAULT 0,
  system_prompt TEXT,
  active_leaf_id TEXT,  -- last message of the branch currently shown
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,
  chat_id       TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  parent_id     TEXT,  -- previous message in the conversation tree (NULL = first)
  role          TEXT NOT NULL CHECK (role IN ('system','user','assistant')),
  kind          TEXT,  -- 'summary' for a compaction node (role = 'system')
  content       TEXT NOT NULL DEFAULT '',
  thinking      TEXT,
  attachments   TEXT,  -- JSON: [{ type: 'image'|'text', name, mime, data|content }]
  stats         TEXT,  -- JSON: generation timings (tokens/s, durations, …)
  provider      TEXT,
  model         TEXT,
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost          REAL    NOT NULL DEFAULT 0,
  error         TEXT,
  created_at    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, created_at);
-- idx_messages_parent is created in db.js migrate(), after parent_id exists.

-- Generic key/value app settings (theme, default model, system prompt, etc.)
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- API keys stored locally, one row per provider.
CREATE TABLE IF NOT EXISTS api_keys (
  provider   TEXT PRIMARY KEY,
  key        TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Daily usage rollup for lightweight stats without scanning all messages.
CREATE TABLE IF NOT EXISTS usage_stats (
  day           TEXT NOT NULL,
  provider      TEXT NOT NULL,
  model         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost          REAL    NOT NULL DEFAULT 0,
  PRIMARY KEY (day, provider, model)
);

-- Knowledge base: named collections of documents, split into embedded chunks
-- for retrieval-augmented answers. Embeddings are float32 BLOBs (unit length).
CREATE TABLE IF NOT EXISTS collections (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  embed_model TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id            TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  kind          TEXT,                 -- pdf | text
  size          INTEGER NOT NULL DEFAULT 0,
  pages         INTEGER,
  chars         INTEGER NOT NULL DEFAULT 0,
  chunk_count   INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'pending', -- pending | processing | ready | error
  progress      REAL NOT NULL DEFAULT 0,
  error         TEXT,
  created_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_collection ON documents(collection_id);

CREATE TABLE IF NOT EXISTS chunks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  idx         INTEGER NOT NULL,
  page        INTEGER,
  text        TEXT NOT NULL,
  embedding   BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_document ON chunks(document_id);

-- Long-term memory: short facts about the user that every chat gets to see.
-- source: 'user' (asked to remember / added by hand) | 'auto' (picked up by the model)
CREATE TABLE IF NOT EXISTS memories (
  id          TEXT PRIMARY KEY,
  content     TEXT NOT NULL,
  source      TEXT NOT NULL DEFAULT 'user',
  chat_id     TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Files the model created in an answer (```file:name.ext blocks), rendered to
-- their real format (pdf, docx, xlsx…). Kept in the encrypted database.
CREATE TABLE IF NOT EXISTS files (
  id          TEXT PRIMARY KEY,
  chat_id     TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  message_id  TEXT REFERENCES messages(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  mime        TEXT NOT NULL,
  size        INTEGER NOT NULL,
  data        BLOB NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_message ON files(message_id);
