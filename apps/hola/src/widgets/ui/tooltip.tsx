/**
 * @name tooltip.tsx
 * @description Tooltip Provider；`delayDuration` 映射到 Base UI 的 `delay`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ComponentProps, ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import overlay from '@widget/ui/overlay.module.css'
import styles from '@widget/ui/tooltip.module.css'

/** Tooltip Provider；`delayDuration` 映射到 Base UI 的 `delay`。 */
export function TooltipProvider({
  delayDuration,
  ...props
}: ComponentProps<typeof BaseTooltip.Provider> & { delayDuration?: number }) {
  return <BaseTooltip.Provider delay={delayDuration} {...props} />
}

export const Tooltip = BaseTooltip.Root

/** 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。 */
export function TooltipTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BaseTooltip.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BaseTooltip.Trigger render={children as ReactElement} {...props} />
  }
  return <BaseTooltip.Trigger {...props}>{children}</BaseTooltip.Trigger>
}

/** 提示文本浮层。 */
export function TooltipContent({
  className,
  side,
  align,
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof BaseTooltip.Popup> & {
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
}) {
  return (
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        className={overlay.positioner}
      >
        <BaseTooltip.Popup className={cx('wgt-TooltipContent', styles.popup, className)} {...props}>
          {children}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  )
}
