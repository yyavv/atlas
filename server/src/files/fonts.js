import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// Noto Sans covers Turkish (ğ ş ı İ …) — the PDF standard fonts don't.
// The packaged app ships them next to server.mjs (scripts/build-server.mjs);
// in development they come straight from node_modules.
export const FONT_FILES = {
  'NotoSans-Regular.ttf': '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf',
  'NotoSans-Bold.ttf': '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf',
  'NotoSans-Italic.ttf': '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf',
  'NotoSans-BoldItalic.ttf': '@expo-google-fonts/noto-sans/700Bold_Italic/NotoSans_700Bold_Italic.ttf',
  'NotoSansMono-Regular.ttf': '@expo-google-fonts/noto-sans-mono/400Regular/NotoSansMono_400Regular.ttf',
  'NotoSansMono-Bold.ttf': '@expo-google-fonts/noto-sans-mono/700Bold/NotoSansMono_700Bold.ttf',
}

const here = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const cache = new Map()

export function font(name) {
  if (cache.has(name)) return cache.get(name)
  const bundled = path.join(here, 'fonts', name)
  const file = fs.existsSync(bundled) ? bundled : require.resolve(FONT_FILES[name])
  const data = fs.readFileSync(file)
  cache.set(name, data)
  return data
}
