# Atlas — Minimal Multi-Model AI Chat

A clean, local-first AI chat desktop app focused on multi-model support and a
premium, developer-tool feel. Inspired by ChatGPT, Claude, Linear, and Notion.

- **Frontend:** React + Vite + TailwindCSS
- **Desktop shell:** Tauri 2
- **Backend:** Node.js + Express
- **Storage:** SQLite (`better-sqlite3`)
- **Providers:** Anthropic Claude first, with a pluggable abstraction for
  OpenAI, Gemini, DeepSeek, OpenRouter later.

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

### Add your API key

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
| `npm run tauri:build` | Build the desktop installer |
| `node scripts/gen-icons.mjs` | Regenerate placeholder app icons |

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
│       │   ├── anthropic.js    # Claude implementation
│       │   ├── models.js       # model catalog + pricing/cost estimation
│       │   └── index.js        # registry + factory
│       └── routes/
│           ├── chats.js        # CRUD + search
│           ├── messages.js     # edit/delete
│           ├── settings.js     # settings, keys, usage, catalog
│           └── stream.js       # SSE streaming chat endpoint
├── src/                    # React frontend
│   ├── components/             # Sidebar, MessageList, Composer, Markdown, …
│   ├── pages/                  # ChatPage
│   ├── services/               # api.js (REST) + stream.js (SSE)
│   ├── store/                  # Zustand store (state + streaming orchestration)
│   ├── hooks/                  # useAutoResize, useClipboard
│   └── utils/                  # formatting helpers
├── src-tauri/              # Tauri desktop shell (Rust)
└── scripts/                # icon generator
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

### Streaming

The server streams via **Server-Sent Events** at `POST /api/chat/stream`,
emitting `meta`, `delta`, `usage`, `title`, `done`, and `error` events. The
frontend (`src/services/stream.js`) parses the stream with `fetch` +
`ReadableStream` and can abort mid-generation. Token counts come from the
Anthropic usage events; cost is estimated from `models.js` pricing.

---

## Features

- ✅ Streaming responses with a stop button
- ✅ Markdown rendering + syntax-highlighted code blocks with copy buttons
- ✅ Edit user messages (re-runs from that point) and regenerate responses
- ✅ Multiple chats, search, rename, pin, delete — auto-titled on first reply
- ✅ Per-message metadata: model, token usage, estimated cost
- ✅ Local API key management + multi-provider architecture
- ✅ Persistent SQLite history with automatic saving
- ✅ Usage dashboard (totals + per-model breakdown) in Settings
- ✅ Dark, minimal UI with a consistent spacing/type system

---

## Data location

The SQLite database lives at:

- **Windows:** `%APPDATA%\atlas-chat\atlas.sqlite`
- **macOS:** `~/Library/Application Support/atlas-chat/atlas.sqlite`
- **Linux:** `~/.local/share/atlas-chat/atlas.sqlite`

Override with the `ATLAS_DATA_DIR` environment variable.

---

## Production desktop builds — note

In development the Express server runs as a separate process and the Tauri
window talks to it over `http://127.0.0.1:8787`. For a fully self-contained
production installer you'll want to ship the Node server as a **Tauri sidecar**
(bundle it as a binary via `pkg`/`nexe` and declare it under
`bundle.externalBin`, spawning it on app startup). This is the recommended next
step and is intentionally left as a documented extension point.

## Roadmap / nice-to-haves

File upload · image upload · memory system · chat folders · tags ·
local embeddings / RAG.
