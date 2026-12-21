/**
 * @name dialog.tsx
 * @description 触发器；保留 `asChild` 形式，内部转成 Base UI 的 `render`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import type { ComponentProps, ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/dialog.module.css'

export const Dialog = BaseDialog.Root
export const DialogPortal = BaseDialog.Portal

/** 触发器；保留 `asChild` 形式，内部转成 Base UI 的 `render`。 */
export function DialogTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BaseDialog.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BaseDialog.Trigger render={children as ReactElement} {...props} />
  }
  return <BaseDialog.Trigger {...props}>{children}</BaseDialog.Trigger>
}

/** 关闭按钮。 */
export const DialogClose = BaseDialog.Close

/** 遮罩层。 */
export function DialogBackdrop({
  className,
  ...props
}: ComponentProps<typeof BaseDialog.Backdrop>) {
  return <BaseDialog.Backdrop className={cx(overlay.backdrop, className)} {...props} />
}

/** 居中内容面板；默认带右上角关闭按钮。 */
export function DialogContent({
  className,
  children,
  hideClose = false,
  ...props
}: ComponentProps<typeof BaseDialog.Popup> & { hideClose?: boolean }) {
  return (
    <BaseDialog.Portal>
      <DialogBackdrop />
      <BaseDialog.Popup className={cx('wgt-DialogContent', overlay.popup, className)} {...props}>
        {children}
        {!hideClose && (
          <BaseDialog.Close className={overlay.closeButton}>
            <X />
            <span className="sr-only">关闭</span>
          </BaseDialog.Close>
        )}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  )
}

/** 对话框头部。 */
export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('wgt-DialogHeader', styles.header, className)} {...props} />
}

/** 对话框底部操作区。 */
export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('wgt-DialogFooter', styles.footer, className)} {...props} />
}

/** 对话框标题。 */
export function DialogTitle({ className, ...props }: ComponentProps<typeof BaseDialog.Title>) {
  return <BaseDialog.Title className={cx('wgt-DialogTitle', styles.title, className)} {...props} />
}

/** 对话框说明。 */
export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof BaseDialog.Description>) {
  return (
    <BaseDialog.Description
      className={cx('wgt-DialogDescription', styles.description, className)}
      {...props}
    />
  )
}
