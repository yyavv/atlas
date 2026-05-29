import { useStore } from '../store/useStore.js'

const SUGGESTIONS = [
  'Explain a tricky concept simply',
  'Write and review a function',
  'Draft a message or summary',
  'Brainstorm ideas for a project',
]

export default function EmptyState() {
  const send = useStore((s) => s.send)
  const streaming = useStore((s) => s.streaming)

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-4">
      <div className="w-full max-w-chat -translate-y-6 text-center">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-accent text-lg font-semibold text-white">
          A
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-content-primary">
          How can I help you today?
        </h1>
        <p className="mt-1.5 text-sm text-content-tertiary">
          Ask anything — your conversations are saved locally.
        </p>

        <div className="mx-auto mt-7 grid max-w-lg grid-cols-1 gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              disabled={streaming}
              onClick={() => send(s)}
              className="rounded-xl border border-border bg-surface-1 px-4 py-3 text-left text-sm text-content-secondary transition-colors hover:border-border-strong hover:bg-surface-2 hover:text-content-primary"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
