import { useRef } from 'react'
import { Copy, Check } from 'lucide-react'
import { useClipboard } from '../hooks/useClipboard.js'

// Wraps a fenced code block with a language label and a copy button.
// `children` is the <code> element produced by react-markdown + rehype-highlight.
export default function CodeBlock({ children }) {
  const preRef = useRef(null)
  const { copied, copy } = useClipboard()

  const codeEl = Array.isArray(children) ? children[0] : children
  const className = codeEl?.props?.className || ''
  const lang = className.match(/language-([\w-]+)/)?.[1] || 'code'

  const handleCopy = () => {
    if (preRef.current) copy(preRef.current.textContent || '')
  }

  return (
    <div className="group/code relative my-3.5 overflow-hidden rounded-xl border border-border bg-[#0b0b0d]">
      <div className="flex items-center justify-between border-b border-border bg-surface-2/40 px-3 py-1.5">
        <span className="font-mono text-[11px] lowercase tracking-wide text-content-tertiary">
          {lang}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-content-tertiary transition-colors hover:bg-surface-3 hover:text-content-primary"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre ref={preRef} className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed">
        {children}
      </pre>
    </div>
  )
}
