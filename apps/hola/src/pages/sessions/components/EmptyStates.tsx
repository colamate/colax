/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement, ReactNode } from 'react'

import { ArrowUpRight } from 'lucide-react'

import { cn } from '@/widgets/lib/cn'
import { SUGGESTIONS } from '../lib/ui-text'
import styles from '../sessions.module.css'

/**
 * 空态：无选中是欢迎（问候 + 输入区 + 建议卡），有选中无消息是会话引导。
 * 建议卡点击只填入输入框，不直接发送。
 */
export function EmptyStates(props: {
  mode: 'welcome' | 'selected'
  selectedTitle?: string
  composer?: ReactNode
  onUseSuggestion: (text: string) => void
}): ReactElement {
  if (props.mode === 'welcome') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-10">
        <div className={cn(styles.fadeIn, 'w-full max-w-[720px]')}>
          <div className="mb-10 text-center">
            <span className="mx-auto mb-5 grid size-11 place-items-center rounded-2xl bg-foreground text-[15px] font-semibold text-background shadow-sm">
              H
            </span>
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.04em] sm:text-[32px]">
              今天想推进什么？
            </h1>
            <p className="mx-auto mt-2.5 max-w-[520px] text-balance text-[14px] leading-6 text-muted-foreground">
              描述任务、贴一段代码，或从左侧工作区继续。第一条消息发送后才会创建会话。
            </p>
          </div>
          {props.composer}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {SUGGESTIONS.map((item) => (
              <button
                key={item}
                type="button"
                className={cn(
                  styles.suggestion,
                  'group flex items-center justify-between gap-3 px-4 py-3 text-left text-[13px] text-foreground',
                )}
                onClick={() => props.onUseSuggestion(item)}
              >
                <span className="truncate">{item}</span>
                <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={cn(styles.fadeIn, 'mx-auto mt-[10vh] max-w-lg text-center')}>
      <span className="mx-auto grid size-10 place-items-center rounded-2xl bg-foreground text-[13px] font-semibold text-background">
        H
      </span>
      <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.02em]">
        开始和 {props.selectedTitle ?? '新对话'} 对话
      </h2>
      <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
        消息由 DeepSeek Harness 运行时生成，目录使用会话配置的工作区。
      </p>
      <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
        {SUGGESTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className={cn(
              styles.suggestion,
              'group flex items-center justify-between gap-3 px-4 py-3 text-[13px]',
            )}
            onClick={() => props.onUseSuggestion(item)}
          >
            <span className="truncate">{item}</span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>
    </div>
  )
}
