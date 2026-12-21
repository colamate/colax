/**
 * @name popover.tsx
 * @description 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Popover as BasePopover } from '@base-ui/react/popover'
import type { ComponentProps, ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/popover.module.css'

export const Popover = BasePopover.Root

/** 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。 */
export function PopoverTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BasePopover.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BasePopover.Trigger render={children as ReactElement} {...props} />
  }
  return <BasePopover.Trigger {...props}>{children}</BasePopover.Trigger>
}

/** 气泡浮层。 */
export function PopoverContent({
  className,
  align = 'center',
  side = 'bottom',
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof BasePopover.Popup> & {
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
  sideOffset?: number
}) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        className={overlay.positioner}
      >
        <BasePopover.Popup className={cx('wgt-PopoverContent', styles.popup, className)} {...props}>
          {children}
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  )
}
