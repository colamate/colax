/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog'
import type { ComponentProps, ReactElement } from 'react'

import { buttonVariants } from '@/widgets/ui/button'
import { cn } from '@/widgets/lib/cn'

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
      <BaseAlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
      <BaseAlertDialog.Popup
        className={cn(
          'fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-popover p-6 shadow-xl transition-[scale,opacity] duration-100 ease-out data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0',
          className,
        )}
        {...props}
      />
    </BaseAlertDialog.Portal>
  )
}

export function AlertDialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-2 text-left', className)} {...props} />
}

export function AlertDialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  )
}

export function AlertDialogTitle({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Title>) {
  return <BaseAlertDialog.Title className={cn('text-base font-semibold', className)} {...props} />
}

export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Description>) {
  return (
    <BaseAlertDialog.Description
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export function AlertDialogCancel({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Close>) {
  return (
    <BaseAlertDialog.Close
      className={cn(buttonVariants({ variant: 'outline' }), className)}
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
    <button
      type="button"
      className={cn(buttonVariants({ variant: 'destructive' }), className)}
      {...props}
    />
  )
}
