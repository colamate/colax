/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cn } from '@/widgets/lib/cn'

const alertVariants = cva(
  'relative flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-sm',
  {
    variants: {
      variant: {
        default: 'border-border bg-card text-card-foreground',
        destructive: 'border-destructive/30 bg-destructive/8 text-destructive',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

/** 页面级提示条；传入 `onClose` 时显示关闭按钮。 */
export function Alert({
  className,
  variant,
  onClose,
  children,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof alertVariants> & { onClose?: () => void }) {
  return (
    <div role="alert" className={cn(alertVariants({ variant }), className)} {...props}>
      <div className="min-w-0 flex-1">{children}</div>
      {onClose !== undefined && (
        <button
          type="button"
          className="shrink-0 rounded p-1 opacity-60 transition-opacity hover:opacity-100"
          aria-label="关闭提示"
          onClick={onClose}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

export function AlertTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('font-medium leading-5', className)} {...props} />
}

export function AlertDescription({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('text-sm leading-5 opacity-80', className)} {...props} />
}
