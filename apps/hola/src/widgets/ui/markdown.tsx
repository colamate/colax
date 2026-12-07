/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cn } from '@/widgets/lib/cn'

/**
 * 助手消息 Markdown 渲染。
 * react-markdown 默认不渲染原始 HTML，避免模型输出注入脚本。
 */
export function Markdown({
  children,
  className,
}: {
  children: string
  className?: string
}): ReactElement {
  return (
    <div
      className={cn(
        'min-w-0 text-sm leading-6 [&_*]:max-w-full [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children: content }) => <p className="my-1.5 first:mt-0 last:mb-0">{content}</p>,
          a: ({ href, children: content }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {content}
            </a>
          ),
          ul: ({ children: content }) => (
            <ul className="my-2 list-disc space-y-1 pl-5">{content}</ul>
          ),
          ol: ({ children: content }) => (
            <ol className="my-2 list-decimal space-y-1 pl-5">{content}</ol>
          ),
          li: ({ children: content }) => <li className="pl-0.5">{content}</li>,
          h1: ({ children: content }) => (
            <h1 className="mb-2 mt-4 text-xl font-semibold tracking-tight">{content}</h1>
          ),
          h2: ({ children: content }) => (
            <h2 className="mb-2 mt-4 text-lg font-semibold tracking-tight">{content}</h2>
          ),
          h3: ({ children: content }) => (
            <h3 className="mb-1.5 mt-3 text-base font-semibold">{content}</h3>
          ),
          h4: ({ children: content }) => (
            <h4 className="mb-1.5 mt-3 text-sm font-semibold">{content}</h4>
          ),
          blockquote: ({ children: content }) => (
            <blockquote className="my-2 border-l-2 border-border pl-3 text-muted-foreground">
              {content}
            </blockquote>
          ),
          hr: () => <hr className="my-3 border-border" />,
          pre: ({ children: content }) => (
            <pre className="my-3 overflow-x-auto rounded-lg bg-black/5 p-3 text-xs leading-5 dark:bg-white/10">
              {content}
            </pre>
          ),
          code: ({ className: codeClassName, children: content }) => {
            const block = typeof codeClassName === 'string' && codeClassName.startsWith('language-')
            return block ? (
              <code className={codeClassName}>{content}</code>
            ) : (
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
                {content}
              </code>
            )
          },
          table: ({ children: content }) => (
            <div className="my-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">{content}</table>
            </div>
          ),
          thead: ({ children: content }) => (
            <thead className="border-b border-border">{content}</thead>
          ),
          th: ({ children: content }) => <th className="px-2 py-1.5 font-semibold">{content}</th>,
          td: ({ children: content }) => (
            <td className="border-t border-border px-2 py-1.5">{content}</td>
          ),
          input: ({ checked, ...props }) => (
            <input
              type="checkbox"
              checked={checked}
              readOnly
              className="mr-1 align-middle accent-primary"
              {...props}
            />
          ),
          strong: ({ children: content }) => <strong className="font-semibold">{content}</strong>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
