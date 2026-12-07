/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

import { cn } from '@/widgets/lib/cn'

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

const sheetVariants = cva(
  'fixed z-50 flex flex-col bg-popover shadow-xl transition-[translate,opacity] duration-200 ease-out data-[starting-style]:opacity-0 data-[ending-style]:opacity-0',
  {
    variants: {
      side: {
        right:
          'inset-y-0 right-0 h-full w-3/4 border-l border-border data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full sm:max-w-md',
        left: 'inset-y-0 left-0 h-full w-3/4 border-r border-border data-[starting-style]:-translate-x-full data-[ending-style]:-translate-x-full sm:max-w-sm',
        bottom:
          'inset-x-0 bottom-0 max-h-[85vh] rounded-t-2xl border-t border-border data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full',
      },
    },
    defaultVariants: { side: 'right' },
  },
)

/** 抽屉内容面板；标题、关闭按钮和底部操作区固定。 */
export function SheetContent({
  className,
  children,
  side,
  title,
  description,
  footer,
  bodyClassName,
  ...props
}: ComponentProps<typeof BaseDialog.Popup> &
  VariantProps<typeof sheetVariants> & {
    title?: string
    description?: string
    footer?: ReactNode
    bodyClassName?: string
  }) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
      <BaseDialog.Popup className={cn(sheetVariants({ side }), 'p-0', className)} {...props}>
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <BaseDialog.Title className="truncate text-base font-semibold tracking-tight">
              {title ?? '面板'}
            </BaseDialog.Title>
            {description !== undefined && (
              <BaseDialog.Description className="mt-0.5 truncate text-xs text-muted-foreground">
                {description}
              </BaseDialog.Description>
            )}
          </div>
          <BaseDialog.Close className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-4" />
            <span className="sr-only">关闭</span>
          </BaseDialog.Close>
        </div>
        <div className={cn('min-h-0 flex-1 overflow-y-auto p-5', bodyClassName)}>{children}</div>
        {footer !== undefined && (
          <div className="shrink-0 border-t border-border px-5 py-4">{footer}</div>
        )}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  )
}
