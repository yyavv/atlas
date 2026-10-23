// Packages the Node server for the desktop app (run before `tauri build`):
//
//   src-tauri/server-dist/server.mjs     the server bundled into one file
//   src-tauri/server-dist/database/      schema.sql
//   src-tauri/server-dist/fonts/         Noto Sans for generated PDFs
//   src-tauri/server-dist/node_modules/  the native SQLCipher addon (can't be bundled)
//   src-tauri/binaries/node-<triple>     this Node.js runtime, shipped as a Tauri sidecar
//
// Bundling Node means the app works without a system Node install — and GUI
// apps on macOS don't see the shell PATH anyway.

import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { FONT_FILES } from '../server/src/files/fonts.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'src-tauri', 'server-dist')
const BIN = path.join(ROOT, 'src-tauri', 'binaries')
const NATIVE = 'better-sqlite3-multiple-ciphers'

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(path.join(OUT, 'database'), { recursive: true })
fs.mkdirSync(BIN, { recursive: true })

// 1. Bundle the server. Bundled CommonJS deps (express…) still call require(),
//    so give the ESM output a real one.
await build({
  entryPoints: [path.join(ROOT, 'server', 'src', 'index.js')],
  outfile: path.join(OUT, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: [NATIVE],
  // CommonJS deps also expect __dirname/__filename (pdfmake's virtual fs does).
  banner: {
    js: [
      "import { createRequire as __cr } from 'node:module';",
      "import { fileURLToPath as __fu } from 'node:url';",
      "import { dirname as __dn } from 'node:path';",
      'const require = __cr(import.meta.url);',
      'const __filename = __fu(import.meta.url);',
      'const __dirname = __dn(__filename);',
    ].join(' '),
  },
  legalComments: 'none',
  logLevel: 'warning',
})
fs.copyFileSync(
  path.join(ROOT, 'server', 'src', 'database', 'schema.sql'),
  path.join(OUT, 'database', 'schema.sql'),
)

fs.mkdirSync(path.join(OUT, 'fonts'))
const require = createRequire(import.meta.url)
for (const [name, pkgPath] of Object.entries(FONT_FILES)) {
  fs.copyFileSync(require.resolve(pkgPath), path.join(OUT, 'fonts', name))
}

// 2. Native addon: JS wrapper + the prebuilt binary for this platform only.
const src = path.join(ROOT, 'node_modules', NATIVE)
const dst = path.join(OUT, 'node_modules', NATIVE)
fs.mkdirSync(path.join(dst, 'prebuilds'), { recursive: true })
fs.copyFileSync(path.join(src, 'package.json'), path.join(dst, 'package.json'))
fs.cpSync(path.join(src, 'lib'), path.join(dst, 'lib'), { recursive: true })
const prebuilt = `${process.platform}-${process.arch}.node`
fs.copyFileSync(path.join(src, 'prebuilds', prebuilt), path.join(dst, 'prebuilds', prebuilt))

// 3. Node runtime as a sidecar named for the Rust target triple.
const triple = execSync('rustc -vV').toString().match(/host: (\S+)/)[1]
const ext = process.platform === 'win32' ? '.exe' : ''
const nodeOut = path.join(BIN, `node-${triple}${ext}`)
fs.copyFileSync(process.execPath, nodeOut)
fs.chmodSync(nodeOut, 0o755)

const mb = (f) => (fs.statSync(f).size / 1e6).toFixed(1) + ' MB'
console.log(`server  → ${path.relative(ROOT, OUT)}/server.mjs (${mb(path.join(OUT, 'server.mjs'))})`)
console.log(`native  → ${prebuilt}`)
console.log(`node    → ${path.relative(ROOT, nodeOut)} (${process.version}, ${mb(nodeOut)})`)
