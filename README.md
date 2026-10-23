# Atlas — Local-first AI Chat

A clean, local-first AI chat desktop app built around **Ollama** for running
models on your own machine, with optional cloud models (Anthropic Claude).
Inspired by ChatGPT, Claude, Linear, and Notion.

- **Frontend:** React + Vite + TailwindCSS
- **Desktop shell:** Tauri 2
- **Backend:** Node.js + Express
- **Storage:** SQLite, optionally SQLCipher-encrypted (`better-sqlite3-multiple-ciphers`)
- **Providers:** Ollama (local, auto-discovered) + Anthropic Claude, behind a
  pluggable provider abstraction.

Everything runs locally. Chats, messages, settings, API keys, and usage stats
are stored in a SQLite database under your OS app-data directory.

---

## Quick start

```bash
npm install

# Run the backend + web frontend together (browser dev)
npm run start          # Express on :8787, Vite on :5173 → open http://localhost:5173

# Or run the full desktop app (Tauri window)
npm run tauri:dev      # starts the Express server + the Tauri window
```

> **Requirements:** Node 18+ and (for the desktop build) the Rust toolchain +
> the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

### Local models (Ollama)

Install [Ollama](https://ollama.com), make sure it is running (`ollama serve`
or the desktop app), and pull a model — either in the terminal
(`ollama pull gemma3:12b`) or from **Settings → Ollama** inside Atlas. Installed
models show up in the model picker automatically.

Atlas talks to `http://127.0.0.1:11434` by default. Change it under
**Settings → Ollama** or with `OLLAMA_HOST` in `.env`.

### Cloud models (optional)

Open **Settings → API Keys** and paste an Anthropic key (`sk-ant-…`). It is
stored locally in the SQLite database and never leaves your machine.

---

## Scripts

| Script | What it does |
| --- | --- |
| `npm run start` | Express + Vite together (browser dev) |
| `npm run server` / `npm run server:dev` | Express API only (`:8787`) |
| `npm run dev` | Vite web frontend only (`:5173`) |
| `npm run build` | Production build of the web frontend → `dist/` |
| `npm run tauri:dev` | Express + the Tauri desktop window |
| `npm run app:build` | Build `Atlas.app` (self-contained, bundles Node + server) |
| `npm run app:install` | Build and install `Atlas.app` to `/Applications` (macOS) |
| `npm run tauri:build` | Build all installers for this OS |
| `npx tauri icon assets/logo.png` | Regenerate app icons from the logo |

---

## Architecture

```
ai-chat-bot/
├── server/                 # Node + Express backend
│   └── src/
│       ├── index.js            # app entry, route mounting
│       ├── config.js           # data dir + db path resolution
│       ├── database/
│       │   ├── schema.sql      # chats, messages, settings, api_keys, usage
│       │   ├── db.js           # connection + migration
│       │   └── repositories.js # typed data access (Chats/Messages/…)
│       ├── providers/          # provider abstraction layer
│       │   ├── base.js         # BaseProvider contract
│       │   ├── ollama.js       # Ollama streaming chat (thinking, images, options)
│       │   ├── ollamaClient.js # Ollama HTTP API (tags, show, ps, pull, delete…)
│       │   ├── anthropic.js    # Claude implementation
│       │   ├── content.js      # attachments → prompt, <think> tag parser
│       │   ├── models.js       # catalog (static cloud + live Ollama), cost
│       │   └── index.js        # registry + factory
│       └── routes/
│           ├── chats.js        # CRUD + search
│           ├── messages.js     # edit/delete
│           ├── settings.js     # settings, keys, usage, catalog
│           ├── ollama.js       # model management (pull/delete/unload/show)
│           └── stream.js       # SSE streaming chat endpoint
├── src/                    # React frontend
│   ├── components/             # Sidebar, MessageList, Composer, Markdown, …
│   ├── pages/                  # ChatPage
│   ├── services/               # api.js (REST) + stream.js (SSE)
│   ├── store/                  # Zustand store (state + streaming orchestration)
│   ├── hooks/                  # useAutoResize, useClipboard
│   └── utils/                  # formatting helpers
├── src-tauri/              # Tauri desktop shell (Rust)
└── assets/                 # logo source (logo.svg) + 1024px logo.png for icons
```

### Provider system

Adding a provider is a single subclass + one registry line. Routes and UI only
ever talk to `BaseProvider`:

```js
// server/src/providers/openai.js
export class OpenAIProvider extends BaseProvider {
  static id = 'openai'
  static label = 'OpenAI'
  async streamChat({ model, messages, onDelta, ... }) { /* … */ }
}

// server/src/providers/index.js
const REGISTRY = {
  [AnthropicProvider.id]: AnthropicProvider,
  [OpenAIProvider.id]: OpenAIProvider,   // ← add here
}
```

Then add the model(s) to `server/src/providers/models.js` with pricing, and the
new provider automatically shows up in the model selector and Settings.
Providers that run locally set `static requiresKey = false`.

Model keys are `"<provider>/<model id>"` (e.g. `ollama/gemma3:12b`). Ollama
model names may contain `/` themselves, so only the first `/` is significant.

### Streaming

The server streams via **Server-Sent Events** at `POST /api/chat/stream`,
emitting `meta`, `thinking`, `delta`, `usage`, `done`, `title`, and `error`
events. The frontend (`src/services/stream.js`) parses the stream with
`fetch` + `ReadableStream` and can abort mid-generation (which also stops
Ollama). Token counts and timings (tokens/s, load time) come from the
provider; cost is estimated for cloud models only.

### Thinking (💡)

For models whose Ollama capabilities include `thinking`, the composer shows a
💡 toggle that sends `think: true/false` (or `low`/`medium`/`high` for
gpt-oss, which can't turn reasoning off). The choice is remembered **per
model**, so e.g. Gemma can stay non-thinking while Qwen thinks. Reasoning
streams into a collapsible block. Models that emit raw `<think>…</think>` in
their output are handled too.

---

## Features

- ✅ Ollama integration: live model list with capabilities (vision, thinking,
  tools), loaded-model indicator, pull with progress, delete, unload from memory
- ✅ 💡 Thinking toggle per model + collapsible reasoning with live timer
- ✅ Per-model parameters: temperature, top_p, top_k, min_p, repeat penalty,
  context length (`num_ctx`), max tokens, seed, keep-alive, model system prompt
- ✅ System prompts at three levels: global → per model → per chat
  (with `{{date}}`, `{{time}}`, `{{model}}` variables)
- ✅ Image attachments for vision models; text/code files inlined into the
  prompt — via picker, drag & drop or paste
- ✅ Knowledge base (RAG): collections of PDFs / text files indexed locally
  with an Ollama embedding model; link a chat to a collection and answers
  cite the excerpts they used ([1], [2] + a sources list with pages)
- ✅ PDF attachments (text extracted per page)
- ✅ File creation: ask for a PDF, Word, Excel, CSV or code file and the model
  writes it in a ```` ```file:name.ext ```` block; the app renders the real file
  (PDF/DOCX from Markdown, XLSX from tables/CSV) and shows a download card
  (save to Downloads / open). Any answer can also be saved as PDF, Word or Markdown
- ✅ Conversation compaction: older messages are condensed into a summary
  written by the model (manually from the context ring, or automatically at
  80% of the context) — messages stay visible and it can be undone
- ✅ Long-term memory: short facts about you shared with every chat — say
  "bunu hatırla" / "bunu unut", or let the model pick up lasting facts
  (strictly; capped at 100). Each change shows under the answer with undo;
  manage, edit or switch it off in Settings → Memory
- ✅ Conversation branching: edits and regenerations keep the old version,
  switch with ‹ 1/2 ›
- ✅ Streaming responses with stop (Esc), edit & resend, regenerate, delete
- ✅ Markdown, syntax-highlighted code (copy / wrap), LaTeX math (KaTeX)
- ✅ Per-message stats: tokens/s, token counts, duration; context usage meter
- ✅ Chats: search, rename, pin, delete, auto-titled by the local model
- ✅ Export a chat as Markdown or JSON
- ✅ Dark / light / system theme, accent colors, chat width, interface size,
  message font size / typeface / line spacing
- ✅ Optional password: encrypted database, lock screen, auto-lock, Touch ID unlock (macOS app)
- ✅ Keyboard shortcuts (see Settings → Shortcuts)
- ✅ Usage stats per model; cloud cost estimation

---

## Password & encryption

**Settings → Security** can set a password. The whole SQLite database (chats,
attachments, settings, API keys) is then encrypted at rest with SQLCipher
(AES-256, SQLCipher 4 format — also opens in DB Browser for SQLite with the
same password) via `better-sqlite3-multiple-ciphers`.

- The server starts **locked**; nothing is decrypted until the app unlocks it.
- The password is never stored by Atlas itself. **If you forget it, the data can't be recovered.**
- **Touch ID** (macOS app, opt-in in Settings → Security): the password is kept
  in the login Keychain and only handed to the app after Touch ID / Apple Watch /
  Mac-password confirmation. Since the app is ad-hoc signed, the Keychain item
  isn't biometry-bound by the OS — the check happens in the app. After a rebuild
  macOS may ask once to allow Keychain access ("Always Allow").
- Unlocking issues an in-memory session token that every API call must send;
  locking (⌘/Ctrl+L, the sidebar lock, or auto-lock after idle) closes the
  database and drops all sessions.
- The API only accepts requests from the app's own origins (Vite dev server,
  Tauri webview), so other websites in your browser can't read local chats.

## Data location

The SQLite database lives at:

- **Windows:** `%APPDATA%\atlas-chat\atlas.sqlite`
- **macOS:** `~/Library/Application Support/atlas-chat/atlas.sqlite`
- **Linux:** `~/.local/share/atlas-chat/atlas.sqlite`

Override with the `ATLAS_DATA_DIR` environment variable.

---

## Building the desktop app

```bash
npm run app:build        # → src-tauri/target/release/bundle/macos/Atlas.app
npm run app:install      # build + install to /Applications (quit Atlas first)
npm run tauri:build      # all bundle formats for this OS (e.g. .app + .dmg)
```

The release build is self-contained: `scripts/build-server.mjs` (run
automatically before `tauri build`) bundles the Express server into a single
file, copies the native SQLCipher addon next to it, and ships the current
Node.js runtime as a Tauri sidecar. On launch the app starts that server on
`127.0.0.1:4000` and stops it on quit; the server also exits by itself if the
app crashes. Data lives in the same app-data directory as in development.

`app:install` copies `Atlas.app` into `/Applications` and removes the build
copy, so Spotlight doesn't list two Atlas apps. The build is
ad-hoc signed, which is fine on the machine that built it; to distribute it to
other Macs you'd need a Developer ID certificate and notarization.

Windows builds still use the older `bin/atlas-server` sidecar
(`tauri.windows.conf.json`), which must be rebuilt for the current server.

## Roadmap / nice-to-haves

Tool calling · memory system · chat folders · tags ·
model comparison · prompt library.
