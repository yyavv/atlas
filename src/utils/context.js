// How full the model's context is for the current branch.

export const AUTO_COMPACT_AT = 0.8

/**
 * @returns {{ used: number, limit: number, pct: number, estimated: boolean } | null}
 *   null when nothing has been measured yet or the context size is unknown.
 */
export function contextUsage(messages, model, prefs = {}, running = []) {
  if (!model) return null
  let used = null
  let estimated = false
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    // The newest measurement wins: a real answer, or a compaction estimate.
    if (m.role === 'assistant' && (m.input_tokens || m.output_tokens)) {
      used = (m.input_tokens || 0) + (m.output_tokens || 0)
      break
    }
    if (m.kind === 'summary' && m.stats?.afterTokens) {
      used = m.stats.afterTokens
      estimated = true
      break
    }
  }
  if (used === null) return null

  const limit =
    prefs.options?.num_ctx ||
    running.find((r) => r.name === model.id)?.contextLength ||
    (model.local ? null : model.contextWindow)
  if (!limit) return null
  return { used, limit, pct: Math.min(1, used / limit), estimated }
}
