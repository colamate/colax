/**
 * @name Notice.tsx
 * @description Hub 就地反馈条：承载成功、错误、警告与说明信息。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactNode } from 'react'

import styles from './Notice.module.css'

export interface NoticeProps {
  /** 语气；影响颜色与语义角色。 */
  tone?: 'info' | 'success' | 'error' | 'warn'
  /** 提示正文。 */
  children: ReactNode
}

/**
 * 渲染就地提示条；错误与警告通过 role 通知辅助技术。
 *
 * @param props 语气与内容
 * @returns 提示条元素
 */
export function Notice({ tone = 'info', children }: NoticeProps) {
  return (
    <div
      className={[styles.notice, styles[tone]].join(' ')}
      role={tone === 'error' || tone === 'warn' ? 'alert' : 'status'}
    >
      {children}
    </div>
  )
}
