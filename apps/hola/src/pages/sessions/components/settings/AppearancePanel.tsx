/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Separator } from '@/widgets/ui/separator'
import { cn } from '@/widgets/lib/cn'
import type { Density, Preferences, ThemeMode } from '../../../../common/config/preferences'

export function AppearancePanel(props: {
  preferences: Preferences
  onChange(next: Preferences): void
}): ReactElement {
  const { preferences } = props
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div className="text-sm font-semibold">主题</div>
        <p className="text-xs text-muted-foreground">跟随系统会随操作系统自动切换明暗。</p>
        <OptionGroup<ThemeMode>
          value={preferences.themeMode}
          onChange={(themeMode) => props.onChange({ ...preferences, themeMode })}
          options={[
            { value: 'light', label: '明亮模式' },
            { value: 'dark', label: '暗黑模式' },
            { value: 'system', label: '跟随系统' },
          ]}
        />
      </section>

      <Separator />

      <section className="space-y-2">
        <div className="text-sm font-semibold">布局</div>
        <p className="text-xs text-muted-foreground">调整控件高度与留白，长列表更适合紧凑布局。</p>
        <OptionGroup<Density>
          value={preferences.density}
          onChange={(density) => props.onChange({ ...preferences, density })}
          options={[
            { value: 'compact', label: '紧凑' },
            { value: 'standard', label: '标准' },
            { value: 'relaxed', label: '宽松' },
          ]}
        />
      </section>

      <Separator />

      <section className="space-y-2">
        <div className="text-sm font-semibold">预览</div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span className="grid size-5 place-items-center rounded-md bg-foreground text-[9px] font-semibold text-background">
              H
            </span>
            Hola
          </div>
          <div className="mt-2 rounded-xl bg-muted px-3 py-2 text-[11px] leading-5">
            这是 AI 回复的排版预览，正文使用系统字体与舒适行高。
          </div>
          <div className="ml-auto mt-2 w-fit max-w-[85%] rounded-xl rounded-br-md bg-secondary px-3 py-2 text-[11px] leading-5">
            这是一条用户消息。
          </div>
          <div className="mt-3 flex items-center justify-between rounded-2xl border border-border bg-card px-3 py-2 text-[10px] text-muted-foreground">
            给 Hola 发消息…
            <span className="grid size-5 place-items-center rounded-full bg-foreground text-background">
              ↑
            </span>
          </div>
        </div>
      </section>
    </div>
  )
}

function OptionGroup<T extends string>(props: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}): ReactElement {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cn(
            'rounded-md px-2 py-1.5 text-xs transition-colors',
            props.value === option.value
              ? 'bg-background font-medium shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
          aria-pressed={props.value === option.value}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
