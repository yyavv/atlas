// Thin REST client around the local Express server.
// In dev, Vite proxies /api -> the Express process.
// In packaged Tauri builds, the frontend is loaded from file://, so relative
// /api requests would hit the app shell instead of the local server.

const DEFAULT_SERVER_ORIGIN = "http://127.0.0.1:4000";
const BASE = import.meta.env.DEV ? "/api" : `${DEFAULT_SERVER_ORIGIN}/api`;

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
      headers: { "Content-Type": "application/json" },
      ...fetchOptions,
      signal: controller?.signal ?? fetchOptions.signal,
    });
    if (!res.ok) {
      let message = res.statusText;
      try {
        const body = await res.json();
        message = body.error || message;
      } catch {
        /* ignore */
      }
      throw new Error(message);
    }
    if (res.status === 204) return null;
    return res.json();
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export const api = {
  health: () => request("/health"),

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

  // messages
  updateMessage: (id, content) =>
    request(`/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    }),
  deleteMessage: (id) => request(`/messages/${id}`, { method: "DELETE" }),
};
