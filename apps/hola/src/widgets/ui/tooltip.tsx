/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ComponentProps, ReactElement } from 'react'

import { cn } from '@/widgets/lib/cn'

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
      <BaseTooltip.Positioner side={side} align={align} sideOffset={sideOffset} className="z-50">
        <BaseTooltip.Popup
          className={cn(
            'overflow-hidden rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md transition-[scale,opacity] duration-100 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  )
}
