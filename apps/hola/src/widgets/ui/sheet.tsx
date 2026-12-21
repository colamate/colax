/**
 * @name sheet.tsx
 * @description 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/sheet.module.css'

export const Sheet = BaseDialog.Root

/** 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。 */
export function SheetTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BaseDialog.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BaseDialog.Trigger render={children as ReactElement} {...props} />
  }
  return <BaseDialog.Trigger {...props}>{children}</BaseDialog.Trigger>
}

export const SheetClose = BaseDialog.Close

/** 抽屉方向。 */
export type SheetSide = 'right' | 'left' | 'bottom'

/** 抽屉内容面板；标题、关闭按钮和底部操作区固定。 */
export function SheetContent({
  className,
  children,
  side = 'right',
  title,
  description,
  footer,
  bodyClassName,
  ...props
}: ComponentProps<typeof BaseDialog.Popup> & {
  side?: SheetSide
  title?: string
  description?: string
  footer?: ReactNode
  bodyClassName?: string
}) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className={overlay.backdrop} />
      <BaseDialog.Popup
        className={cx('wgt-SheetContent', styles.popup, styles[side], className)}
        {...props}
      >
        <div className={styles.header}>
          <div className={styles.headerText}>
            <BaseDialog.Title className={styles.title}>{title ?? '面板'}</BaseDialog.Title>
            {description !== undefined && (
              <BaseDialog.Description className={styles.description}>
                {description}
              </BaseDialog.Description>
            )}
          </div>
          <BaseDialog.Close className={styles.close}>
            <X />
            <span className="sr-only">关闭</span>
          </BaseDialog.Close>
        </div>
        <div className={cx(styles.body, bodyClassName)}>{children}</div>
        {footer !== undefined && <div className={styles.footer}>{footer}</div>}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  )
}
