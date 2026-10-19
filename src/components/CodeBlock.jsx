import { useRef, useState } from 'react'
import { Copy, Check, WrapText } from 'lucide-react'
import { useClipboard } from '../hooks/useClipboard.js'

// Wraps a fenced code block with a language label and a copy button.
// `children` is the <code> element produced by react-markdown + rehype-highlight.
export default function CodeBlock({ children }) {
  const preRef = useRef(null)
  const { copied, copy } = useClipboard()
  const [wrap, setWrap] = useState(false)

  const codeEl = Array.isArray(children) ? children[0] : children
  const className = codeEl?.props?.className || ''
  const lang = className.match(/language-([\w-]+)/)?.[1] || 'code'

  const handleCopy = () => {
    if (preRef.current) copy(preRef.current.textContent || '')
  }

  return (
    <div className="group/code relative my-3.5 overflow-hidden rounded-xl border border-border bg-code">
      <div className="flex items-center justify-between border-b border-border bg-surface-2/40 px-3 py-1.5">
        <span className="font-mono text-[0.6875rem] lowercase tracking-wide text-content-tertiary">
          {lang}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setWrap((v) => !v)}
            title={wrap ? 'Satır kaydırmayı kapat' : 'Satırları kaydır'}
            className={`rounded-md p-1 transition-colors hover:bg-surface-3 hover:text-content-primary ${
              wrap ? 'text-content-primary' : 'text-content-tertiary'
            }`}
          >
            <WrapText size={13} />
          </button>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.6875rem] text-content-tertiary transition-colors hover:bg-surface-3 hover:text-content-primary"
          >
            {copied ? <Check size={13} className="animate-pop text-emerald-500" /> : <Copy size={13} />}
            {copied ? 'Kopyalandı' : 'Kopyala'}
          </button>
        </div>
      </div>
      <pre
        ref={preRef}
        className={`overflow-x-auto p-3.5 font-mono text-[0.87em] leading-relaxed ${
          wrap ? 'whitespace-pre-wrap break-words' : ''
        }`}
      >
        {children}
      </pre>
    </div>
  )
}
