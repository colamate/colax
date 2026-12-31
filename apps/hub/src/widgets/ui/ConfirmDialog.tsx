/**
 * @name ConfirmDialog.tsx
 * @description Hub 危险操作二次确认弹层，支持 Esc 关闭与焦点回归。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

import { Button } from './Button'
import styles from './ConfirmDialog.module.css'

export interface ConfirmDialogProps {
  /** 是否展示弹层。 */
  open: boolean
  /** 弹层标题。 */
  title: string
  /** 正文说明或补充表单。 */
  children?: ReactNode
  /** 确认按钮文案。 */
  confirmLabel?: string
  /** 是否使用危险语气。 */
  danger?: boolean
  /** 提交中禁用交互。 */
  loading?: boolean
  /** 确认回调。 */
  onConfirm: () => void
  /** 关闭回调。 */
  onClose: () => void
}

/**
 * 渲染可键盘操作的确认弹层；打开时聚焦确认按钮，关闭时回归触发元素。
 *
 * @param props 文案、状态与回调
 * @returns 弹层元素或 null
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = '确认',
  danger = false,
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    previousFocus.current = document.activeElement as HTMLElement | null
    confirmRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previousFocus.current?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hub-confirm-title"
      >
        <div className={styles.header}>
          <h2 id="hub-confirm-title" className={styles.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} aria-label="关闭弹窗" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        {children === undefined ? null : <div className={styles.body}>{children}</div>}
        <div className={styles.footer}>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            取消
          </Button>
          <Button
            ref={confirmRef}
            variant={danger ? 'danger' : 'primary'}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
