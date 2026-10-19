import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import 'katex/dist/katex.min.css'
import CodeBlock from './CodeBlock.jsx'

// Many local models write LaTeX with \( … \) and \[ … \] delimiters, which
// remark-math doesn't understand — normalise them to $ / $$ (outside code).
function normalizeMath(text) {
  if (!text || !text.includes('\\')) return text
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `$$${m}$$`)
            .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m}$`),
    )
    .join('')
}

const remarkPlugins = [remarkGfm, [remarkMath, { singleDollarTextMath: true }]]
const rehypePlugins = [
  [rehypeKatex, { throwOnError: false, strict: 'ignore' }],
  [rehypeHighlight, { detect: true, ignoreMissing: true }],
]

// Memoised so streaming token updates only re-render when text changes.
function MarkdownBase({ content, className = 'prose-chat' }) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={{
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          a: ({ node, ...props }) => <a target="_blank" rel="noreferrer noopener" {...props} />,
        }}
      >
        {normalizeMath(content)}
      </ReactMarkdown>
    </div>
  )
}

export default memo(MarkdownBase)
