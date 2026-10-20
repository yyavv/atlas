import { useEffect, useRef, useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { useStore } from '../store/useStore.js'
import Message from './Message.jsx'

export default function MessageList() {
  const messages = useStore((s) => s.messages)
  const streaming = useStore((s) => s.streaming)
  const activeChatId = useStore((s) => s.activeChatId)
  const compacting = useStore((s) => s.compacting)
  const bottomRef = useRef(null)
  const containerRef = useRef(null)
  const stickToBottom = useRef(true)
  const [showJump, setShowJump] = useState(false)

  // Track whether the user has scrolled up; only auto-scroll if pinned to bottom.
  const onScroll = () => {
    const el = containerRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    stickToBottom.current = distance < 120
    setShowJump(distance > 400)
  }

  useEffect(() => {
    if (stickToBottom.current) {
      bottomRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' })
    }
  }, [messages, streaming, compacting])

  // Jump to bottom instantly when switching chats.
  useEffect(() => {
    stickToBottom.current = true
    bottomRef.current?.scrollIntoView()
  }, [activeChatId])

  const jump = () => {
    stickToBottom.current = true
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={containerRef} onScroll={onScroll} className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-chat px-4 py-6">
          {messages.map((m, i) => (
            <Message key={m.id} message={m} isLast={i === messages.length - 1} />
          ))}
          {compacting && (
            <div className="my-8 flex items-center justify-center gap-2.5 text-sm text-content-tertiary animate-rise-in">
              <span className="typing-dots">
                <span />
                <span />
                <span />
              </span>
              <span className="shimmer-text">Sohbet özetleniyor…</span>
            </div>
          )}
          <div ref={bottomRef} className="h-2" />
        </div>
      </div>
      {showJump && (
        <button
          onClick={jump}
          className="popover absolute bottom-3 left-1/2 grid h-8 w-8 -translate-x-1/2 place-items-center text-content-secondary transition-colors hover:text-content-primary animate-pop-in"
          title="En alta git"
        >
          <ArrowDown size={16} className="animate-bounce [animation-iteration-count:2]" />
        </button>
      )}
    </div>
  )
}
