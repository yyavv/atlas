// Thin REST client around the local Express server.
// In dev, Vite proxies /api -> http://127.0.0.1:8787.

const BASE = '/api'

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    let message = res.statusText
    try {
      const body = await res.json()
      message = body.error || message
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  health: () => request('/health'),

  // catalog / settings
  getCatalog: () => request('/settings/catalog'),
  getSettings: () => request('/settings'),
  setSetting: (key, value) =>
    request(`/settings/${key}`, { method: 'PUT', body: JSON.stringify({ value }) }),
  getUsage: () => request('/settings/usage'),

  // api keys
  getKeyStatus: () => request('/settings/keys'),
  setKey: (provider, key) =>
    request(`/settings/keys/${provider}`, { method: 'PUT', body: JSON.stringify({ key }) }),
  deleteKey: (provider) => request(`/settings/keys/${provider}`, { method: 'DELETE' }),

  // chats
  listChats: (q) => request(`/chats${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getChat: (id) => request(`/chats/${id}`),
  createChat: (data = {}) => request('/chats', { method: 'POST', body: JSON.stringify(data) }),
  updateChat: (id, data) =>
    request(`/chats/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteChat: (id) => request(`/chats/${id}`, { method: 'DELETE' }),

  // messages
  updateMessage: (id, content) =>
    request(`/messages/${id}`, { method: 'PATCH', body: JSON.stringify({ content }) }),
  deleteMessage: (id) => request(`/messages/${id}`, { method: 'DELETE' }),
}
