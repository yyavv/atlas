import { Code2, Lightbulb, PenLine, Sparkles, Terminal, Settings } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import Logo from './Logo.jsx'
import CapabilityBadges from './CapabilityBadges.jsx'

const SUGGESTIONS = [
  { icon: Lightbulb, text: 'Karmaşık bir konuyu basitçe açıkla' },
  { icon: Code2, text: 'Bir fonksiyon yaz ve kodunu incele' },
  { icon: PenLine, text: 'Bir e-posta ya da özet taslağı hazırla' },
  { icon: Sparkles, text: 'Yeni bir proje için fikir üret' },
]

function greeting() {
  const h = new Date().getHours()
  if (h < 6) return 'İyi geceler'
  if (h < 12) return 'Günaydın'
  if (h < 18) return 'İyi günler'
  return 'İyi akşamlar'
}

export default function EmptyState() {
  const send = useStore((s) => s.send)
  const streaming = useStore((s) => s.streaming)
  const ollama = useStore((s) => s.catalog.ollama)
  const models = useStore((s) => s.catalog.models)
  const model = useStore((s) => s.currentModel())
  const openSettings = useStore((s) => s.openSettings)
  const refreshCatalog = useStore((s) => s.refreshCatalog)
  const hasLocalModels = models.some((m) => m.local)

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4">
      <div className="w-full max-w-chat -translate-y-4 text-center">
        <div className="relative mx-auto mb-5 h-12 w-12">
          <div className="absolute inset-0 rounded-full bg-accent/40 blur-xl animate-halo" />
          <Logo size={48} className="relative animate-float" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-content-primary animate-rise-in">
          {greeting()}! Bugün ne yapalım?
        </h1>
        {model && (
          <div className="mt-2 flex items-center justify-center gap-2 text-sm text-content-tertiary">
            <span>{model.label}</span>
            {model.details?.parameterSize && <span>· {model.details.parameterSize}</span>}
            <CapabilityBadges capabilities={model.capabilities} compact />
          </div>
        )}

        {!ollama?.online ? (
          <SetupCard
            title="Ollama'ya bağlanılamadı"
            lines={[
              'Ollama uygulamasını açın ya da terminalde çalıştırın:',
              'ollama serve',
            ]}
            actions={
              <>
                <button className="btn-accent px-3 py-1.5" onClick={refreshCatalog}>
                  Tekrar dene
                </button>
                <button className="btn-ghost px-3 py-1.5" onClick={() => openSettings('ollama')}>
                  <Settings size={14} /> Adresi değiştir
                </button>
              </>
            }
          />
        ) : !hasLocalModels ? (
          <SetupCard
            title="Henüz yerel model yok"
            lines={['Ayarlar > Ollama bölümünden bir model indirin ya da terminalde:', 'ollama pull gemma3']}
            actions={
              <button className="btn-accent px-3 py-1.5" onClick={() => openSettings('ollama')}>
                Model indir
              </button>
            }
          />
        ) : (
          <div className="mx-auto mt-8 grid max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
            {SUGGESTIONS.map(({ icon: Icon, text }, i) => (
              <button
                key={text}
                style={{ animationDelay: `${120 + i * 60}ms` }}
                disabled={streaming}
                onClick={() => send(text)}
                className="group flex animate-rise-in items-center gap-3 rounded-xl border border-border bg-surface-1 px-4 py-3 text-left text-sm text-content-secondary transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2 hover:text-content-primary hover:shadow-lg hover:shadow-black/10"
              >
                <Icon size={16} className="shrink-0 text-content-tertiary transition-all duration-200 group-hover:scale-110 group-hover:text-accent" />
                {text}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function SetupCard({ title, lines, actions }) {
  return (
    <div className="mx-auto mt-8 max-w-md animate-rise-in rounded-xl border border-border bg-surface-1 p-5 text-left">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-content-primary">
        <Terminal size={15} className="text-accent" />
        {title}
      </div>
      <p className="text-sm text-content-secondary">{lines[0]}</p>
      <code className="mt-2 block rounded-lg bg-code px-3 py-2 font-mono text-[0.8125rem] text-content-primary">
        {lines[1]}
      </code>
      <div className="mt-4 flex gap-2">{actions}</div>
    </div>
  )
}
