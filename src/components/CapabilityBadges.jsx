import { Eye, Lightbulb, Wrench, AudioLines } from 'lucide-react'

const BADGES = {
  vision: { icon: Eye, label: 'Görsel', title: 'Görsel girdi destekler' },
  thinking: { icon: Lightbulb, label: 'Düşünme', title: 'Düşünme (reasoning) destekler' },
  tools: { icon: Wrench, label: 'Araçlar', title: 'Araç çağırma (tool calling) destekler' },
  audio: { icon: AudioLines, label: 'Ses', title: 'Ses girdisi destekler' },
}

export default function CapabilityBadges({ capabilities = [], compact = false }) {
  const shown = Object.keys(BADGES).filter((c) => capabilities.includes(c))
  if (shown.length === 0) return null
  return (
    <span className="inline-flex items-center gap-1">
      {shown.map((c) => {
        const { icon: Icon, label, title } = BADGES[c]
        return (
          <span key={c} title={title} className="badge bg-surface-3 text-content-tertiary">
            <Icon size={11} />
            {!compact && label}
          </span>
        )
      })}
    </span>
  )
}
