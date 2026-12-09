/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Switch as BaseSwitch } from '@base-ui/react/switch'
import type { ComponentProps } from 'react'

import { cn } from '@/widgets/lib/cn'

/** 开关；白色开启态 + 高对比关闭态。 */
export function Switch({ className, ...props }: ComponentProps<typeof BaseSwitch.Root>) {
  return (
    <BaseSwitch.Root
      className={cn(
        'peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:bg-white data-[checked]:ring-1 data-[checked]:ring-border data-[unchecked]:bg-zinc-300 dark:data-[unchecked]:bg-zinc-500',
        className,
      )}
      {...props}
    >
      <BaseSwitch.Thumb className="pointer-events-none block size-4 rounded-full bg-white shadow-md ring-1 ring-black/5 transition-transform data-[checked]:translate-x-4 data-[checked]:bg-zinc-400 data-[unchecked]:translate-x-0 dark:ring-white/10" />
    </BaseSwitch.Root>
  )
}
