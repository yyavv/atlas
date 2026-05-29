import { useStore } from '../store/useStore.js'
import TopBar from '../components/TopBar.jsx'
import MessageList from '../components/MessageList.jsx'
import Composer from '../components/Composer.jsx'
import EmptyState from '../components/EmptyState.jsx'

export default function ChatPage() {
  const messages = useStore((s) => s.messages)
  const error = useStore((s) => s.error)
  const hasConversation = messages.length > 0

  return (
    <div className="flex h-full flex-col">
      <TopBar />

      {error && (
        <div className="mx-auto mt-3 w-full max-w-chat px-4">
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        </div>
      )}

      {hasConversation ? <MessageList /> : <EmptyState />}

      <Composer />
    </div>
  )
}
