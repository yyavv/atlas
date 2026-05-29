import fs from 'node:fs'
import Database from 'better-sqlite3'
import { DB_PATH, SCHEMA_PATH } from '../config.js'

let db

export function getDb() {
  if (db) return db
  db = new Database(DB_PATH)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf-8')
  db.exec(schema)
  return db
}

export function closeDb() {
  if (db) {
    db.close()
    db = undefined
  }
}
