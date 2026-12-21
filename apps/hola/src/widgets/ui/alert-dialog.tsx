/**
 * @name alert-dialog.tsx
 * @description 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog'
import type { ComponentProps, ReactElement } from 'react'

import { buttonClass } from '@widget/ui/button'
import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/alert-dialog.module.css'

export const AlertDialog = BaseAlertDialog.Root

/** 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。 */
export function AlertDialogTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BaseAlertDialog.Trigger render={children as ReactElement} {...props} />
  }
  return <BaseAlertDialog.Trigger {...props}>{children}</BaseAlertDialog.Trigger>
}

/** 二次确认对话框内容；使用 alert-dialog 语义强制用户显式响应。 */
export function AlertDialogContent({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Popup>) {
  return (
    <BaseAlertDialog.Portal>
      <BaseAlertDialog.Backdrop className={overlay.backdrop} />
      <BaseAlertDialog.Popup
        className={cx('wgt-AlertDialogContent', overlay.popup, className)}
        {...props}
      />
    </BaseAlertDialog.Portal>
  )
}

/** 确认框头部。 */
export function AlertDialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('wgt-AlertDialogHeader', styles.header, className)} {...props} />
}

/** 确认框底部操作区。 */
export function AlertDialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('wgt-AlertDialogFooter', styles.footer, className)} {...props} />
}

/** 确认框标题。 */
export function AlertDialogTitle({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Title>) {
  return (
    <BaseAlertDialog.Title
      className={cx('wgt-AlertDialogTitle', styles.title, className)}
      {...props}
    />
  )
}

/** 确认框说明。 */
export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Description>) {
  return (
    <BaseAlertDialog.Description
      className={cx('wgt-AlertDialogDescription', styles.description, className)}
      {...props}
    />
  )
}

/** 取消按钮。 */
export function AlertDialogCancel({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Close>) {
  return (
    <BaseAlertDialog.Close
      className={(state) =>
        buttonClass(
          'outline',
          'default',
          typeof className === 'function' ? className(state) : className,
        )
      }
      {...props}
    />
  )
}

/**
 * 危险操作按钮。
 * 不直接使用 Base UI Close，交由调用方在异步完成后关闭，避免请求未完成就消失。
 */
export function AlertDialogAction({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button type="button" className={buttonClass('destructive', 'default', className)} {...props} />
  )
}
