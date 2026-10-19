import crypto from 'node:crypto'
import { isEncrypted, isOpen } from './database/db.js'

// Session tokens handed out after a successful unlock. Kept in memory only, so
// restarting the server (or locking) invalidates every session.
const tokens = new Set()

export function issueToken() {
  const token = crypto.randomBytes(32).toString('hex')
  tokens.add(token)
  return token
}

export function revokeAllTokens() {
  tokens.clear()
}

export function hasValidToken(req) {
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  return Boolean(token && tokens.has(token))
}

// Only the app itself may talk to this server: the Vite dev server, the
// Tauri webview, or tools without an Origin (curl). This blocks random
// websites open in a browser from reading chats via 127.0.0.1.
const ALLOWED_ORIGIN =
  /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|tauri:\/\/localhost|https?:\/\/tauri\.localhost)$/

export function isAllowedOrigin(origin) {
  return !origin || ALLOWED_ORIGIN.test(origin)
}

export function originGuard(req, res, next) {
  if (isAllowedOrigin(req.get('origin'))) return next()
  res.status(403).json({ error: 'Origin not allowed' })
}

/** Require an unlocked database + a session token when a password is set. */
export function authGuard(req, res, next) {
  if (!isEncrypted()) return next()
  if (!isOpen()) return res.status(423).json({ error: 'Veritabanı kilitli.', code: 'LOCKED' })
  if (!hasValidToken(req)) {
    return res.status(401).json({ error: 'Oturum gerekli.', code: 'AUTH_REQUIRED' })
  }
  next()
}
