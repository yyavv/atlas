import { useState, useCallback } from 'react'

// Copy text and expose a transient `copied` flag for button feedback.
export function useClipboard(timeout = 1600) {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(
    async (text) => {
      try {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), timeout)
      } catch {
        /* clipboard unavailable */
      }
    },
    [timeout]
  )
  return { copied, copy }
}
