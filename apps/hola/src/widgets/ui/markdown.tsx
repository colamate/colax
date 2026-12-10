/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cx } from '@/widgets/lib/cx'
import styles from './markdown.module.css'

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
    <div className={cx(styles.markdown, className)}>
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
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
