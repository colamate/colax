/**
 * @name StateView.tsx
 * @description Hub 空态与错误态视图：提供明确下一步动作与重试入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AlertCircle, Inbox, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from './Button'
import styles from './StateView.module.css'

export interface StateViewProps {
  /** 主标题。 */
  title: string
  /** 说明文案。 */
  description?: string
  /** 图标；默认空态使用收件箱图标。 */
  icon?: LucideIcon
  /** 是否按错误态渲染（危险色与 alert 语义）。 */
  error?: boolean
  /** 可选操作按钮组。 */
  actions?: ReactNode
}

/**
 * 渲染空态或错误态；禁止空白页面。
 *
 * @param props 文案、语义与操作
 * @returns 状态视图元素
 */
export function StateView({ title, description, icon, error = false, actions }: StateViewProps) {
  const Icon = icon ?? (error ? AlertCircle : Inbox)
  return (
    <div className={styles.state} role={error ? 'alert' : 'status'}>
      <Icon
        size={28}
        strokeWidth={1.5}
        aria-hidden="true"
        className={error ? styles.errorIcon : styles.icon}
      />
      <h3 className={styles.title}>{title}</h3>
      {description === undefined ? null : <p className={styles.description}>{description}</p>}
      {actions === undefined ? null : <div className={styles.actions}>{actions}</div>}
    </div>
  )
}

export interface ErrorStateProps {
  /** 中文错误提示。 */
  message: string
  /** 重试回调。 */
  onRetry: () => void
}

/** 统一的接口失败就地展示与重试。 */
export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <StateView
      title="加载失败"
      description={message}
      error
      actions={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          重试
        </Button>
      }
    />
  )
}

export interface EmptyStateProps {
  /** 空态标题。 */
  title: string
  /** 空态说明。 */
  description: string
  /** 主操作文案。 */
  actionLabel?: string
  /** 主操作回调。 */
  onAction?: () => void
}

/** 统一空态与下一步动作。 */
export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <StateView
      title={title}
      description={description}
      actions={
        actionLabel === undefined || onAction === undefined ? undefined : (
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        )
      }
    />
  )
}
