import { useEffect, useRef } from 'react'

// Grow a textarea with its content up to a max height, then scroll.
export function useAutoResize(value, maxHeight = 220) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    const next = Math.min(el.scrollHeight, maxHeight)
    el.style.height = `${next}px`
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [value, maxHeight])
  return ref
}
