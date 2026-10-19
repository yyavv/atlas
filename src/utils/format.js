// Small formatting helpers used across the UI.

export function formatCost(cost) {
  if (!cost || cost <= 0) return '$0.00'
  if (cost < 0.01) return `$${cost.toFixed(4)}`
  return `$${cost.toFixed(2)}`
}

export function formatTokens(n) {
  if (!n) return '0'
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const v = bytes / 1024 ** i
  return `${v.toFixed(v < 10 && i > 0 ? 1 : 0)} ${units[i]}`
}

export function formatDuration(ms) {
  if (!ms || ms < 0) return '0 sn'
  if (ms < 1000) return `${ms} ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} sn`
  const m = Math.floor(s / 60)
  return `${m} dk ${Math.round(s % 60)} sn`
}

export function formatRelativeTime(ts) {
  if (!ts) return ''
  const diff = Date.now() - ts
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'şimdi'
  if (min < 60) return `${min} dk önce`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} sa önce`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day} gün önce`
  return new Date(ts).toLocaleDateString('tr-TR', { month: 'short', day: 'numeric' })
}

// Group chats into Bugün / Dün / Son 7 gün / Daha eski buckets.
export function groupChatsByDate(chats) {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayMs = 86400000

  const buckets = { Sabitlenmiş: [], Bugün: [], Dün: [], 'Son 7 gün': [], 'Son 30 gün': [], 'Daha eski': [] }
  for (const chat of chats) {
    const t = chat.updated_at
    if (chat.pinned) buckets['Sabitlenmiş'].push(chat)
    else if (t >= startOfToday) buckets['Bugün'].push(chat)
    else if (t >= startOfToday - dayMs) buckets['Dün'].push(chat)
    else if (t >= startOfToday - 7 * dayMs) buckets['Son 7 gün'].push(chat)
    else if (t >= startOfToday - 30 * dayMs) buckets['Son 30 gün'].push(chat)
    else buckets['Daha eski'].push(chat)
  }
  return Object.entries(buckets).filter(([, list]) => list.length > 0)
}
