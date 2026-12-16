/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Check, Copy } from 'lucide-react'
import { isValidElement, useState, type ReactElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cx } from '@/widgets/lib/cx'
import { copyText } from '@/widgets/lib/clipboard'
import styles from './markdown.module.css'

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

/** 代码块：保留原始 pre 渲染，并在标题栏提供语言与复制。 */
function CodeBlock({ children }: { children?: ReactNode }): ReactElement {
  const [copied, setCopied] = useState(false)
  const language = nodeLanguage(children)
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeHead}>
        <span className={styles.codeLang}>{language === '' ? '代码' : language}</span>
        <button
          type="button"
          className={styles.codeCopy}
          aria-label="复制代码"
          onClick={() => {
            void copyText(nodeText(children))
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1200)
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  )
}

/**
 * 助手消息 Markdown 渲染。
 * react-markdown 默认不渲染原始 HTML，避免模型输出注入脚本；排版由容器后代选择器统一。
 */
export function Markdown({
  children,
  className,
}: {
  children: string
  className?: string
}): ReactElement {
  return (
    <div className={cx('wgt-Markdown', styles.markdown, className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: content }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {content}
            </a>
          ),
          input: ({ checked, ...props }) => (
            <input type="checkbox" checked={checked} readOnly {...props} />
          ),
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
