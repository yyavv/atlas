// macOS: copy the freshly built Atlas.app to /Applications (run via `npm run app:install`).
//
// The build copy is removed afterwards — otherwise Spotlight lists two
// "Atlas" apps (one under src-tauri/target/…/macos).

import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUILT = path.join(ROOT, 'src-tauri', 'target', 'release', 'bundle', 'macos', 'Atlas.app')
const TARGET = '/Applications/Atlas.app'

if (process.platform !== 'darwin') {
  console.error('app:install is for macOS; on other platforms use the installer from `npm run tauri:build`.')
  process.exit(1)
}
if (!fs.existsSync(BUILT)) {
  console.error(`No build found at ${path.relative(ROOT, BUILT)} — run \`npm run app:build\` first.`)
  process.exit(1)
}
let running = false
try {
  execSync(`pgrep -f ${JSON.stringify(`${TARGET}/Contents/MacOS/atlas`)}`, { stdio: 'ignore' })
  running = true
} catch {
  /* not running */
}
if (running) {
  console.error('Atlas is running — quit it (⌘Q) and run `node scripts/install-app.mjs` again.')
  process.exit(1)
}

fs.rmSync(TARGET, { recursive: true, force: true })
execSync(`cp -R ${JSON.stringify(BUILT)} /Applications/`)
fs.rmSync(BUILT, { recursive: true, force: true })
console.log(`Installed → ${TARGET}`)
