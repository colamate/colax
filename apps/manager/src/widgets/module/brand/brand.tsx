/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { cn } from '@/widgets/lib/cn'

/** 侧栏与登录页共用的品牌块。 */
export function Brand(props: { color?: string; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', props.className)}>
      <span
        className="grid size-8 place-items-center rounded-lg text-sm font-bold text-white"
        style={{ background: props.color ?? 'var(--primary)' }}
      >
        C
      </span>
      <span className="flex flex-col leading-tight">
        <strong className="text-sm font-semibold">Colax</strong>
        <small className="text-[11px] text-muted-foreground">管理端 · Manager</small>
      </span>
    </div>
  )
}
