/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Popover as BasePopover } from '@base-ui/react/popover'
import type { ComponentProps, ReactElement } from 'react'

import { cn } from '@/widgets/lib/cn'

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

export function PopoverContent({
  className,
  align = 'center',
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof BasePopover.Popup> & {
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
}) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner sideOffset={sideOffset} align={align} className="z-50">
        <BasePopover.Popup
          className={cn(
            'w-72 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg outline-none transition-[scale,opacity] duration-100 ease-out data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  )
}
