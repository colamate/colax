/**
 * @name markdown.tsx
 * @description 代码块：标题栏 + 复制；diff/patch 按行着色，其余保留原始 pre。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, Copy } from 'lucide-react'
import { isValidElement, useState, type ReactElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'

import { cx } from '@widget/lib/cx'
import { parseFileLink, parseInlineCodeFile } from '@widget/lib/markdown-links'
import { copyText } from '@widget/lib/clipboard'
import styles from '@widget/ui/markdown.module.css'

function nodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (isValidElement(node)) {
    return nodeText((node.props as { children?: ReactNode }).children)
  }
  return ''
}

function nodeLanguage(node: ReactNode): string {
  if (isValidElement(node)) {
    const className = (node.props as { className?: string }).className ?? ''
    const match = /language-([\w-]+)/.exec(className)
    if (match?.[1] !== undefined) return match[1]
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const language = nodeLanguage(child)
      if (language !== '') return language
    }
  }
  return ''
}

function diffClass(line: string): string {
  if (line.startsWith('@@')) return styles.diffHunk ?? ''
  if (line.startsWith('+++') || line.startsWith('---')) return styles.diffFile ?? ''
  if (line.startsWith('+')) return styles.diffAdd ?? ''
  if (line.startsWith('-')) return styles.diffRemove ?? ''
  return styles.diffContext ?? ''
}

/** 代码块：标题栏 + 复制；diff/patch 按行着色，其余保留原始 pre。 */
function CodeBlock({ children }: { children?: ReactNode }): ReactElement {
  const [copied, setCopied] = useState(false)
  const language = nodeLanguage(children)
  const text = nodeText(children)
  const isDiff = language === 'diff' || language === 'patch'
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeHead}>
        <span className={styles.codeLang}>{language === '' ? '代码' : language}</span>
        <button
          type="button"
          className={styles.codeCopy}
          aria-label="复制代码"
          onClick={() => {
            void copyText(text)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1200)
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      {isDiff ? (
        <div className={styles.diff} role="table" aria-label="代码差异">
          {text.split('\n').map((line, index) => (
            <div
              key={`${String(index)}-${line.slice(0, 8)}`}
              className={cx(styles.diffLine, diffClass(line))}
            >
              {line === '' ? ' ' : line}
            </div>
          ))}
        </div>
      ) : (
        <pre>{children}</pre>
      )}
    </div>
  )
}

/**
 * 助手消息 Markdown 渲染。
 * react-markdown 默认不渲染原始 HTML，避免模型输出注入脚本；支持 GFM、KaTeX 数学公式与 diff/patch。
 * 提供 `onOpenFile` 时，本地文件链接会转成右侧栏打开动作并支持 `#L12` 行号。
 */
export function Markdown({
  children,
  className,
  onOpenFile,
}: {
  children: string
  className?: string
  onOpenFile?: (path: string, line: number | null) => void
}): ReactElement {
  return (
    <div className={cx('wgt-Markdown', styles.markdown, className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ href, children: content }) => {
            const file = href !== undefined && onOpenFile !== undefined ? parseFileLink(href) : null
            if (file !== null && onOpenFile !== undefined) {
              return (
                <button
                  type="button"
                  className={styles.fileLink}
                  title={file.line === null ? file.path : `${file.path}:${String(file.line)}`}
                  onClick={() => onOpenFile(file.path, file.line)}
                >
                  {content}
                </button>
              )
            }
            return (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {content}
              </a>
            )
          },
          input: ({ checked, ...props }) => (
            <input type="checkbox" checked={checked} readOnly {...props} />
          ),
          code: ({ className, children: content }) => {
            if (className === undefined && onOpenFile !== undefined) {
              const text = nodeText(content)
              const file = parseInlineCodeFile(text)
              if (file !== null) {
                return (
                  <button
                    type="button"
                    className={styles.fileLink}
                    data-testid="inline-file-link"
                    title={file.line === null ? file.path : `${file.path}:${String(file.line)}`}
                    onClick={() => onOpenFile(file.path, file.line)}
                  >
                    {text}
                  </button>
                )
              }
            }
            return <code className={className}>{content}</code>
          },
          pre: ({ children: content }) => <CodeBlock>{content}</CodeBlock>,
          table: ({ children: content }) => (
            <div className={styles.tableWrap}>
              <table>{content}</table>
            </div>
          ),
          img: ({ src, alt }) => <img className={styles.image} src={src} alt={alt ?? ''} />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
