// Small formatting helpers used across the UI.

export function formatCost(cost) {
  if (!cost || cost <= 0) return '$0.00'
  if (cost < 0.01) return `$${cost.toFixed(4)}`
  return `$${cost.toFixed(2)}`
}

export function formatTokens(n) {
  if (!n) return '0'
  if (n < 1000) return String(n)
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`
}

export function formatRelativeTime(ts) {
  if (!ts) return ''
  const diff = Date.now() - ts
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day}d ago`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

// Group chats into Today / Yesterday / Previous 7 days / Older buckets.
export function groupChatsByDate(chats) {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayMs = 86400000

  const buckets = { Today: [], Yesterday: [], 'Previous 7 days': [], Older: [] }
  for (const chat of chats) {
    const t = chat.updated_at
    if (t >= startOfToday) buckets.Today.push(chat)
    else if (t >= startOfToday - dayMs) buckets.Yesterday.push(chat)
    else if (t >= startOfToday - 7 * dayMs) buckets['Previous 7 days'].push(chat)
    else buckets.Older.push(chat)
  }
  return Object.entries(buckets).filter(([, list]) => list.length > 0)
}
