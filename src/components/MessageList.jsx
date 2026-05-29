import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore.js'
import Message from './Message.jsx'

export default function MessageList() {
  const messages = useStore((s) => s.messages)
  const streaming = useStore((s) => s.streaming)
  const activeChatId = useStore((s) => s.activeChatId)
  const bottomRef = useRef(null)
  const containerRef = useRef(null)
  const stickToBottom = useRef(true)

  // Track whether the user has scrolled up; only auto-scroll if pinned to bottom.
  const onScroll = () => {
    const el = containerRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    stickToBottom.current = distance < 120
  }

  useEffect(() => {
    if (stickToBottom.current) {
      bottomRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' })
    }
  }, [messages, streaming])

  // Jump to bottom instantly when switching chats.
  useEffect(() => {
    stickToBottom.current = true
    bottomRef.current?.scrollIntoView()
  }, [activeChatId])

  return (
    <div ref={containerRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-chat px-4 py-6">
        {messages.map((m, i) => (
          <Message
            key={m.id}
            message={m}
            isLast={i === messages.length - 1}
          />
        ))}
        <div ref={bottomRef} className="h-2" />
      </div>
    </div>
  )
}
