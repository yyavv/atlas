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
