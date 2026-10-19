import fs from 'node:fs'
import Database from 'better-sqlite3-multiple-ciphers'
import { DB_PATH, SCHEMA_PATH } from '../config.js'

// The database can be encrypted at rest with SQLCipher (AES-256). When it is,
// the server starts "locked": nothing is opened until the user unlocks it with
// their password, and the password itself is never stored anywhere.

let db

// Columns added after the first release. `CREATE TABLE IF NOT EXISTS` won't
// touch an existing database, so add anything missing in place.
const ADDED_COLUMNS = [
  ['chats', 'system_prompt', 'TEXT'],
  ['messages', 'thinking', 'TEXT'],
  ['messages', 'attachments', 'TEXT'],
  ['messages', 'stats', 'TEXT'],
]

const PLAIN_HEADER = 'SQLite format 3\u0000'

export class DbLockedError extends Error {
  constructor() {
    super('Veritabanı kilitli. Şifrenizle kilidi açın.')
    this.status = 423
    this.code = 'LOCKED'
  }
}

export class WrongPasswordError extends Error {
  constructor() {
    super('Şifre yanlış.')
    this.status = 401
    this.code = 'WRONG_PASSWORD'
  }
}

/** True when the database file exists and isn't a plain SQLite file. */
export function isEncrypted() {
  if (!fs.existsSync(DB_PATH)) return false
  const fd = fs.openSync(DB_PATH, 'r')
  try {
    const buf = Buffer.alloc(16)
    const read = fs.readSync(fd, buf, 0, 16, 0)
    if (read === 0) return false // empty file → brand-new database
    return buf.toString('latin1') !== PLAIN_HEADER
  } finally {
    fs.closeSync(fd)
  }
}

export function isOpen() {
  return Boolean(db)
}

// SQLCipher v4 settings, so the file can also be opened with e.g.
// DB Browser for SQLite (SQLCipher 4 defaults) using the same password.
function applyCipher(conn) {
  conn.pragma(`cipher = 'sqlcipher'`)
  conn.pragma('legacy = 4')
}

function connect(password) {
  const conn = new Database(DB_PATH)
  if (password) {
    applyCipher(conn)
    conn.key(Buffer.from(password, 'utf8'))
  }
  try {
    conn.prepare('SELECT count(*) FROM sqlite_master').get()
  } catch (err) {
    conn.close()
    if (err.code === 'SQLITE_NOTADB') throw password ? new WrongPasswordError() : new DbLockedError()
    throw err
  }
  return conn
}

function migrate(conn) {
  for (const [table, column, type] of ADDED_COLUMNS) {
    const cols = conn.prepare(`PRAGMA table_info(${table})`).all()
    if (!cols.some((c) => c.name === column)) {
      conn.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    }
  }
}

/** Open (and if needed create/migrate) the database. Throws if the password is wrong. */
export function openDb(password = null) {
  if (db) return db
  const conn = connect(password)
  conn.pragma('journal_mode = WAL')
  conn.pragma('foreign_keys = ON')
  conn.exec(fs.readFileSync(SCHEMA_PATH, 'utf-8'))
  migrate(conn)
  db = conn
  return db
}

export function getDb() {
  if (db) return db
  if (isEncrypted()) throw new DbLockedError()
  return openDb()
}

/** Check a password against the encrypted file without touching the open connection. */
export function verifyPassword(password) {
  if (!isEncrypted()) return true
  const conn = connect(password)
  conn.close()
  return true
}

/**
 * Encrypt, re-encrypt or decrypt the database in place.
 * `next` empty → remove encryption. Rekeying isn't possible in WAL mode, so
 * the journal is switched to DELETE for the duration.
 */
export function changePassword(current, next) {
  if (isEncrypted()) verifyPassword(current)
  const conn = getDb()
  conn.pragma('wal_checkpoint(TRUNCATE)')
  conn.pragma('journal_mode = DELETE')
  try {
    if (next) applyCipher(conn)
    conn.rekey(Buffer.from(next || '', 'utf8'))
  } finally {
    conn.pragma('journal_mode = WAL')
  }
}

export function closeDb() {
  if (db) {
    db.close()
    db = undefined
  }
}
