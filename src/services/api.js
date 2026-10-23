// Thin REST client around the local Express server.
// In dev, Vite proxies /api -> the Express process.
// In packaged Tauri builds, the frontend is loaded from file://, so relative
// /api requests would hit the app shell instead of the local server.

const DEFAULT_SERVER_ORIGIN = "http://127.0.0.1:4000";
export const BASE = import.meta.env.DEV ? "/api" : `${DEFAULT_SERVER_ORIGIN}/api`;

// Session token from /auth/unlock — kept in memory only, so reloading the
// page or restarting the app asks for the password again.
let authToken = null;
let onAuthLost = null;

export function setAuthToken(token) {
  authToken = token || null;
}

/** Called when the server says the session is gone (locked / token invalid). */
export function setAuthLostHandler(fn) {
  onAuthLost = fn;
}

export function authHeaders() {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

export function checkAuthLost(status, code) {
  if ((status === 401 || status === 423) && (code === "LOCKED" || code === "AUTH_REQUIRED")) {
    onAuthLost?.();
    return true;
  }
  return false;
}

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForLocalServer({ retries = 40, delayMs = 250 } = {}) {
  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      await request("/health");
      return true;
    } catch (err) {
      lastError = err;
      if (attempt < retries) await wait(delayMs);
    }
  }

  throw lastError || new Error("Local server is unavailable.");
}

async function request(path, options = {}) {
  const { timeoutMs, ...fetchOptions } = options;
  const controller = timeoutMs ? new AbortController() : null;
  const timeoutId =
    timeoutMs && controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const res = await fetch(BASE + path, {
      ...fetchOptions,
      headers: { "Content-Type": "application/json", ...authHeaders() },
      signal: controller?.signal ?? fetchOptions.signal,
    });
    if (!res.ok) {
      let message = res.statusText;
      let code = null;
      try {
        const body = await res.json();
        message = body.error || message;
        code = body.code || null;
      } catch {
        /* ignore */
      }
      checkAuthLost(res.status, code);
      const err = new Error(message);
      err.status = res.status;
      err.code = code;
      throw err;
    }
    if (res.status === 204) return null;
    return res.json();
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export const api = {
  health: () => request("/health"),

  // password lock / encryption
  authStatus: () => request("/auth/status"),
  unlock: (password) =>
    request("/auth/unlock", { method: "POST", body: JSON.stringify({ password }) }),
  lock: () => request("/auth/lock", { method: "POST" }),
  setPassword: (current, next) =>
    request("/auth/password", {
      method: "POST",
      body: JSON.stringify({ current, next }),
    }),

  // catalog / settings
  getCatalog: () => request("/settings/catalog"),
  getSettings: () => request("/settings"),
  setSetting: (key, value) =>
    request(`/settings/${key}`, {
      method: "PUT",
      body: JSON.stringify({ value }),
    }),
  getUsage: () => request("/settings/usage"),

  // api keys
  getKeyStatus: () => request("/settings/keys"),
  setKey: (provider, key) =>
    request(`/settings/keys/${provider}`, {
      method: "PUT",
      body: JSON.stringify({ key }),
    }),
  deleteKey: (provider) =>
    request(`/settings/keys/${provider}`, { method: "DELETE" }),

  // chats
  listChats: (q) => request(`/chats${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  getChat: (id) => request(`/chats/${id}`),
  createChat: (data = {}) =>
    request("/chats", { method: "POST", body: JSON.stringify(data) }),
  updateChat: (id, data) =>
    request(`/chats/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteChat: (id) => request(`/chats/${id}`, { method: "DELETE" }),
  compactChat: (chatId, data) =>
    request(`/chats/${chatId}/compact`, { method: "POST", body: JSON.stringify(data) }),
  uncompactChat: (chatId, summaryId) =>
    request(`/chats/${chatId}/uncompact`, {
      method: "POST",
      body: JSON.stringify({ summaryId }),
    }),
  switchBranch: (chatId, messageId) =>
    request(`/chats/${chatId}/branch`, {
      method: "POST",
      body: JSON.stringify({ messageId }),
    }),

  // messages
  updateMessage: (id, content) =>
    request(`/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    }),
  deleteMessage: (id) => request(`/messages/${id}`, { method: "DELETE" }),

  // knowledge base
  // files created by the model / exported answers (saved to ~/Downloads)
  saveFile: (id, open = false) =>
    request(`/files/${id}/save`, { method: "POST", body: JSON.stringify({ open }) }),
  exportMessage: (messageId, format) =>
    request("/files/export", { method: "POST", body: JSON.stringify({ messageId, format }) }),

  // long-term memory
  listMemories: () => request("/memories"),
  addMemory: (content) => request("/memories", { method: "POST", body: JSON.stringify({ content }) }),
  updateMemory: (id, content) =>
    request(`/memories/${id}`, { method: "PATCH", body: JSON.stringify({ content }) }),
  deleteMemory: (id) => request(`/memories/${id}`, { method: "DELETE" }),
  clearMemories: () => request("/memories", { method: "DELETE" }),
  undoMemory: (messageId) => request(`/memories/undo/${messageId}`, { method: "POST" }),

  listCollections: () => request("/collections"),
  createCollection: (data) =>
    request("/collections", { method: "POST", body: JSON.stringify(data) }),
  updateCollection: (id, data) =>
    request(`/collections/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteCollection: (id) => request(`/collections/${id}`, { method: "DELETE" }),
  listDocuments: (collectionId) => request(`/collections/${collectionId}/documents`),
  uploadDocument: (collectionId, doc) =>
    request(`/collections/${collectionId}/documents`, {
      method: "POST",
      body: JSON.stringify(doc),
    }),
  deleteDocument: (collectionId, docId) =>
    request(`/collections/${collectionId}/documents/${docId}`, { method: "DELETE" }),
  searchCollection: (collectionId, query) =>
    request(`/collections/${collectionId}/search`, {
      method: "POST",
      body: JSON.stringify({ query }),
    }),

  // files
  extractFile: (name, mime, data) =>
    request("/files/extract", {
      method: "POST",
      body: JSON.stringify({ name, mime, data }),
    }),

  // ollama
  ollamaStatus: () => request("/ollama/status"),
  ollamaModels: () => request("/ollama/models"),
  ollamaRunning: () => request("/ollama/ps"),
  ollamaShow: (name) => request(`/ollama/show?name=${encodeURIComponent(name)}`),
  ollamaUnload: (name) =>
    request("/ollama/unload", { method: "POST", body: JSON.stringify({ name }) }),
  ollamaDelete: (name) =>
    request("/ollama/models", { method: "DELETE", body: JSON.stringify({ name }) }),
  ollamaPull,
};

/**
 * Download a model, reporting Ollama's progress lines as they arrive.
 * Resolves when the pull finishes; rejects on error. Abort via `signal`.
 */
async function ollamaPull(name, { onProgress, signal } = {}) {
  const res = await fetch(`${BASE}/ollama/pull`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ name }),
    signal,
  });
  if (!res.ok || !res.body) {
    let message = res.statusText;
    try {
      message = (await res.json()).error || message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let last = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      const data = JSON.parse(line);
      if (data.error) throw new Error(data.error);
      last = data;
      onProgress?.(data);
    }
  }
  if (last?.status !== "success") throw new Error("İndirme tamamlanmadı.");
  return last;
}
