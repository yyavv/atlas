import { Router } from 'express'
import { DB_PATH } from '../config.js'
import {
  isEncrypted,
  isOpen,
  openDb,
  closeDb,
  verifyPassword,
  changePassword,
  WrongPasswordError,
} from '../database/db.js'
import { issueToken, revokeAllTokens, hasValidToken } from '../security.js'
import { invalidate as clearSearchCache } from '../documents/search.js'

const router = Router()

const MIN_LENGTH = 4
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

router.get('/status', (req, res) => {
  const passwordSet = isEncrypted()
  res.json({
    passwordSet,
    locked: passwordSet && (!isOpen() || !hasValidToken(req)),
    dbPath: DB_PATH,
  })
})

router.post('/unlock', async (req, res, next) => {
  if (!isEncrypted()) return res.json({ token: null })
  const password = String(req.body?.password || '')
  try {
    if (isOpen()) verifyPassword(password)
    else openDb(password)
    res.json({ token: issueToken() })
  } catch (err) {
    if (!(err instanceof WrongPasswordError)) return next(err)
    await sleep(800) // slow down guessing
    res.status(401).json({ error: err.message, code: err.code })
  }
})

router.post('/lock', (req, res) => {
  if (isEncrypted()) {
    revokeAllTokens()
    clearSearchCache() // decrypted document text/vectors held in memory
    closeDb()
  }
  res.status(204).end()
})

// Set, change or remove the password. `next` empty → remove encryption.
router.post('/password', async (req, res, next) => {
  const current = String(req.body?.current || '')
  const nextPassword = String(req.body?.next || '')
  const encrypted = isEncrypted()

  if (encrypted && !hasValidToken(req)) {
    return res.status(401).json({ error: 'Oturum gerekli.', code: 'AUTH_REQUIRED' })
  }
  if (!encrypted && !nextPassword) return res.status(400).json({ error: 'Yeni şifre gerekli.' })
  if (nextPassword && nextPassword.length < MIN_LENGTH) {
    return res.status(400).json({ error: `Şifre en az ${MIN_LENGTH} karakter olmalı.` })
  }

  try {
    changePassword(current, nextPassword)
  } catch (err) {
    if (!(err instanceof WrongPasswordError)) return next(err)
    await sleep(800)
    return res.status(401).json({ error: 'Mevcut şifre yanlış.', code: err.code })
  }

  revokeAllTokens()
  res.json({ passwordSet: Boolean(nextPassword), token: nextPassword ? issueToken() : null })
})

export default router
