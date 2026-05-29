import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Minimal, dependency-free .env loader.
//
// Loads (in order) the project-root `.env` and then `server/.env` if they
// exist. Variables already present in the real environment always win, so
// shell exports and `npm_config_*` overrides are never clobbered.

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')

function applyEnvFile(file) {
  if (!fs.existsSync(file)) return
  const text = fs.readFileSync(file, 'utf-8')
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    if (!key) continue
    let value = line.slice(eq + 1).trim()
    // Strip a single layer of matching quotes.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = value
  }
}

applyEnvFile(path.join(ROOT, '.env'))
applyEnvFile(path.join(ROOT, 'server', '.env'))
