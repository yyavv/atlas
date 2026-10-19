import { useState } from 'react'
import { X } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import { Modal } from './ui.jsx'

const PRESETS = [
  { label: 'Kısa ve öz', text: 'Yanıtlarını kısa, net ve doğrudan ver. Gereksiz giriş cümleleri kullanma.' },
  { label: 'Kod asistanı', text: 'Sen deneyimli bir yazılım mühendisisin. Çalışan, okunabilir kod yaz ve kısa açıklamalar ekle.' },
  { label: 'Türkçe öğretmen', text: 'Konuları adım adım, örneklerle ve sade bir Türkçeyle anlat.' },
  { label: 'Çevirmen', text: 'Sana verilen metni anlamını koruyarak doğal bir dille çevir. Sadece çeviriyi yaz.' },
]

export default function ChatSettingsModal() {
  const close = useStore((s) => s.closeChatSettings)
  const activeChat = useStore((s) => s.activeChat)
  const draftChatSystem = useStore((s) => s.draftChatSystem)
  const setChatSystemPrompt = useStore((s) => s.setChatSystemPrompt)
  const [text, setText] = useState((activeChat ? activeChat.system_prompt : draftChatSystem) || '')

  const save = async () => {
    await setChatSystemPrompt(text.trim())
    close()
  }

  return (
    <Modal onClose={close} className="w-full max-w-lg">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <div>
          <div className="text-sm font-semibold text-content-primary">Sohbet talimatları</div>
          <div className="text-xs text-content-tertiary">
            Yalnızca bu sohbet için geçerli; genel ve modele özel talimatların yerine geçer.
          </div>
        </div>
        <button className="icon-btn h-8 w-8" onClick={close} title="Kapat">
          <X size={18} />
        </button>
      </div>
      <div className="space-y-3 p-5">
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && save()}
          rows={7}
          placeholder="Ör. Bu sohbette bir seyahat planlayıcısı gibi davran…"
          className="input resize-none leading-relaxed"
        />
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => setText(p.text)}
              className="rounded-full border border-border px-2.5 py-1 text-xs text-content-secondary transition-colors hover:border-border-strong hover:text-content-primary"
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="text-[0.6875rem] text-content-tertiary">
          Değişkenler: <code>{'{{date}}'}</code>, <code>{'{{time}}'}</code>, <code>{'{{model}}'}</code>
        </p>
      </div>
      <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
        {text && (
          <button className="btn-ghost mr-auto px-3 py-1.5" onClick={() => setText('')}>
            Temizle
          </button>
        )}
        <button className="btn-ghost px-3 py-1.5" onClick={close}>
          Vazgeç
        </button>
        <button className="btn-accent px-3 py-1.5" onClick={save}>
          Kaydet
        </button>
      </div>
    </Modal>
  )
}
