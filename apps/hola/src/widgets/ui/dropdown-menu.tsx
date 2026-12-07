/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Menu as BaseMenu } from '@base-ui/react/menu'
import { Check } from 'lucide-react'
import type { ComponentProps, ReactElement } from 'react'

import { cn } from '@/widgets/lib/cn'

export const DropdownMenu = BaseMenu.Root

/** 触发器；保留 `asChild`，内部转成 Base UI 的 `render`。 */
export function DropdownMenuTrigger({
  asChild = false,
  children,
  ...props
}: ComponentProps<typeof BaseMenu.Trigger> & { asChild?: boolean }) {
  if (asChild) {
    return <BaseMenu.Trigger render={children as ReactElement} {...props} />
  }
  return <BaseMenu.Trigger {...props}>{children}</BaseMenu.Trigger>
}

/** 菜单浮层；`align` 与 `sideOffset` 交给 Positioner。 */
export function DropdownMenuContent({
  className,
  align = 'start',
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof BaseMenu.Popup> & {
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
}) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner align={align} sideOffset={sideOffset} className="z-50 outline-none">
        <BaseMenu.Popup
          className={cn(
            'min-w-36 overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg transition-[scale,opacity] duration-100 ease-out data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  )
}

/** 菜单项；把旧的 `onSelect` 语义映射到 Base UI 的点击。 */
export function DropdownMenuItem({
  className,
  inset,
  onSelect,
  onClick,
  ...props
}: ComponentProps<typeof BaseMenu.Item> & {
  inset?: boolean
  onSelect?: ComponentProps<typeof BaseMenu.Item>['onClick']
}) {
  return (
    <BaseMenu.Item
      className={cn(
        'relative flex cursor-default select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4',
        inset === true && 'pl-8',
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        onSelect?.(event)
      }}
      {...props}
    />
  )
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: ComponentProps<typeof BaseMenu.CheckboxItem>) {
  return (
    <BaseMenu.CheckboxItem
      className={cn(
        'relative flex cursor-default select-none items-center rounded-md py-1.5 pl-8 pr-2 text-sm outline-none data-[highlighted]:bg-accent',
        className,
      )}
      checked={checked}
      {...props}
    >
      <span className="absolute left-2 flex size-4 items-center justify-center">
        <BaseMenu.CheckboxItemIndicator>
          <Check className="size-4" />
        </BaseMenu.CheckboxItemIndicator>
      </span>
      {children}
    </BaseMenu.CheckboxItem>
  )
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.Separator>) {
  return <BaseMenu.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}
