import { useState } from 'react'
import {
  PanelLeftOpen,
  SquarePen,
  ScrollText,
  Download,
  Copy,
  FileJson,
  FileText,
  Sun,
  Moon,
  MonitorSmartphone,
} from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { chatToMarkdown, chatToJson, downloadText, safeFilename } from '../utils/export.js'
import { findModel, keyOf } from '../utils/models.js'
import { MOD } from '../hooks/useShortcuts.js'

const THEME_CYCLE = { dark: 'light', light: 'system', system: 'dark' }
const THEME_ICON = { dark: Moon, light: Sun, system: MonitorSmartphone }
const THEME_LABEL = { dark: 'Koyu tema', light: 'Açık tema', system: 'Sistem teması' }

export default function TopBar() {
  const sidebarCollapsed = useStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const newChat = useStore((s) => s.newChat)
  const activeChat = useStore((s) => s.activeChat)
  const chats = useStore((s) => s.chats)
  const activeChatId = useStore((s) => s.activeChatId)
  const messages = useStore((s) => s.messages)
  const draftChatSystem = useStore((s) => s.draftChatSystem)
  const openChatSettings = useStore((s) => s.openChatSettings)
  const theme = useStore((s) => s.settings.theme)
  const updateSetting = useStore((s) => s.updateSetting)

  const title = chats.find((c) => c.id === activeChatId)?.title || activeChat?.title
  const hasCustomSystem = Boolean((activeChat ? activeChat.system_prompt : draftChatSystem)?.trim())
  const ThemeIcon = THEME_ICON[theme] || Moon

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-3">
      {sidebarCollapsed && (
        <>
          <button className="icon-btn h-8 w-8" onClick={toggleSidebar} title={`Kenar çubuğunu aç (${MOD}+B)`}>
            <PanelLeftOpen size={17} />
          </button>
          <button className="icon-btn h-8 w-8" onClick={newChat} title={`Yeni sohbet (${MOD}+⇧+O)`}>
            <SquarePen size={16} />
          </button>
        </>
      )}
      <div className="min-w-0 flex-1 px-1">
        <span className="block truncate text-sm font-medium text-content-secondary">
          {!title || title === 'New chat' ? 'Yeni sohbet' : title}
        </span>
      </div>

      <button
        className={`icon-btn relative h-8 w-8 ${hasCustomSystem ? 'text-accent hover:text-accent' : ''}`}
        onClick={openChatSettings}
        title="Bu sohbetin talimatları (system prompt)"
      >
        <ScrollText size={16} />
        {hasCustomSystem && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />}
      </button>

      {messages.length > 0 && <ExportMenu title={title} messages={messages} chat={activeChat} />}

      <button
        className="icon-btn h-8 w-8"
        onClick={() => updateSetting('theme', THEME_CYCLE[theme] || 'dark')}
        title={`${THEME_LABEL[theme]} — değiştirmek için tıklayın`}
      >
        <ThemeIcon key={theme} size={16} className="animate-spin-in" />
      </button>
    </header>
  )
}

function ExportMenu({ title, messages, chat }) {
  const [open, setOpen] = useState(false)
  const models = useStore((s) => s.catalog.models)
  const toast = useStore((s) => s.toast)

  const labelFor = (m) => findModel(models, keyOf(m.provider, m.model))?.label || m.model || 'Asistan'
  const name = safeFilename(title)
  const clean = messages.filter((m) => !m.streaming)

  const actions = [
    {
      icon: Copy,
      label: 'Markdown olarak kopyala',
      run: async () => {
        await navigator.clipboard.writeText(chatToMarkdown(title, clean, labelFor))
        toast('Sohbet panoya kopyalandı')
      },
    },
    {
      icon: FileText,
      label: 'Markdown indir (.md)',
      run: () => downloadText(`${name}.md`, chatToMarkdown(title, clean, labelFor)),
    },
    {
      icon: FileJson,
      label: 'JSON indir',
      run: () => downloadText(`${name}.json`, chatToJson(chat, clean), 'application/json'),
    },
  ]

  return (
    <div className="relative">
      <button className="icon-btn h-8 w-8" onClick={() => setOpen((v) => !v)} title="Dışa aktar">
        <Download size={16} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="popover absolute right-0 top-10 z-20 w-56 overflow-hidden py-1 origin-top-right animate-pop-in">
            {actions.map(({ icon: Icon, label, run }) => (
              <button
                key={label}
                onClick={() => {
                  setOpen(false)
                  Promise.resolve(run()).catch(() => toast('Dışa aktarma başarısız', 'error'))
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-content-secondary transition-colors hover:bg-surface-3 hover:text-content-primary"
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
