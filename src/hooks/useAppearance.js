import { useEffect } from 'react'
import { useStore } from '../store/useStore.js'

// Reflect theme / accent / size / typography settings onto <html> data attributes,
// which the CSS variables in index.css key off.
export function useAppearance() {
  const theme = useStore((s) => s.settings.theme)
  const accent = useStore((s) => s.settings.accent)
  const chatWidth = useStore((s) => s.settings.chatWidth)
  const uiScale = useStore((s) => s.settings.uiScale)
  const chatFontSize = useStore((s) => s.settings.chatFontSize)
  const chatFont = useStore((s) => s.settings.chatFont)
  const lineHeight = useStore((s) => s.settings.lineHeight)
  const motion = useStore((s) => s.settings.motion)

  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      root.dataset.theme = resolved
      root.classList.toggle('dark', resolved === 'dark')
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.accent = accent
  }, [accent])

  useEffect(() => {
    const root = document.documentElement.dataset
    root.width = chatWidth
    root.uiScale = uiScale
    root.chatSize = chatFontSize
    root.chatFont = chatFont
    root.lineHeight = lineHeight
    root.motion = motion
  }, [chatWidth, uiScale, chatFontSize, chatFont, lineHeight, motion])
}
