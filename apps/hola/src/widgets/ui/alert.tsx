/**
 * @name alert.tsx
 * @description 提示条视觉变体。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { X } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/alert.module.css'

/** 提示条视觉变体。 */
export type AlertVariant = 'default' | 'destructive'

/** 页面级提示条；传入 `onClose` 时显示关闭按钮。 */
export function Alert({
  className,
  variant = 'default',
  onClose,
  children,
  ...props
}: ComponentProps<'div'> & { variant?: AlertVariant; onClose?: () => void }) {
  return (
    <div
      role="alert"
      className={cx(
        'wgt-Alert',
        styles.alert,
        variant === 'destructive' && styles.destructive,
        className,
      )}
      {...props}
    >
      <div className={styles.body}>{children}</div>
      {onClose !== undefined && (
        <button type="button" className={styles.close} aria-label="关闭提示" onClick={onClose}>
          <X />
        </button>
      )}
    </div>
  )
}

/** 提示标题。 */
export function AlertTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.title, className)} {...props} />
}

/** 提示正文。 */
export function AlertDescription({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.description, className)} {...props} />
}
