/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Check, LogOut, RotateCcw, UserRound } from 'lucide-react'
import type { ReactElement } from 'react'

import { Avatar, AvatarFallback } from '@/widgets/ui/avatar'
import { Button } from '@/widgets/ui/button'
import { Separator } from '@/widgets/ui/separator'
import { Sheet, SheetContent } from '@/widgets/ui/sheet'
import { cn } from '@/widgets/lib/cn'
import {
  DENSITY_LABELS,
  FONT_SIZE_LABELS,
  MODE_LABELS,
  PRESET_COLORS,
  type Density,
  type FontScale,
  type ThemeMode,
  type ThemeSettings,
} from '../../../common/config/themes'

const FONT_PREVIEW_PX: Record<FontScale, number> = {
  small: 13,
  standard: 14,
  large: 16,
}

/**
 * 设置面板：主题相关的三项（外观 / 字号 / 布局）与账户操作集中在这里，
 * 左侧栏底部只保留一个用户入口，避免侧栏出现多套并列控件。
 */
export function SettingsPanel(props: {
  open: boolean
  settings: ThemeSettings
  accountName: string
  accountEmail: string
  apiBase: string
  busy?: boolean
  mobile?: boolean
  onClose: () => void
  onChange: (settings: ThemeSettings) => void
  onReset: () => void
  onSignOut: () => void
}): ReactElement {
  const update = (patch: Partial<ThemeSettings>): void => {
    props.onChange({ ...props.settings, ...patch })
  }

  return (
    <Sheet open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent
        side={props.mobile === true ? 'bottom' : 'right'}
        title="设置"
        className={cn(props.mobile === true ? 'max-h-[82vh]' : 'w-[380px] sm:max-w-[380px]')}
        footer={
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[10px] text-muted-foreground">
              API {props.apiBase}
            </span>
            <Button variant="ghost" size="sm" onClick={props.onReset}>
              <RotateCcw />
              恢复默认
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">主题</h3>

            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">外观</span>
              <OptionGroup<ThemeMode>
                value={props.settings.mode}
                onChange={(mode) => update({ mode })}
                options={(['light', 'dark', 'system'] as const).map((value) => ({
                  value,
                  label: MODE_LABELS[value],
                }))}
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">字体大小</span>
              <OptionGroup<FontScale>
                value={props.settings.fontScale}
                onChange={(fontScale) => update({ fontScale })}
                options={(['small', 'standard', 'large'] as const).map((value) => ({
                  value,
                  label: FONT_SIZE_LABELS[value],
                }))}
              />
              <p
                className="text-muted-foreground"
                style={{ fontSize: FONT_PREVIEW_PX[props.settings.fontScale] }}
              >
                Aa 正文预览
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">布局</span>
              <OptionGroup<Density>
                value={props.settings.density}
                onChange={(density) => update({ density })}
                options={(['compact', 'standard', 'relaxed'] as const).map((value) => ({
                  value,
                  label: DENSITY_LABELS[value],
                }))}
              />
              <p className="text-[11px] text-muted-foreground">
                紧凑适合数据密集，宽松适合演示与大屏。
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-xs text-muted-foreground">强调色</span>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((color) => {
                  const selected = props.settings.primaryColor.toLowerCase() === color.toLowerCase()
                  return (
                    <button
                      key={color}
                      type="button"
                      className="grid size-7 place-items-center rounded-full text-white transition-transform hover:scale-105"
                      style={{
                        background: color,
                        boxShadow: selected
                          ? `0 0 0 2px var(--surface), 0 0 0 4px ${color}`
                          : undefined,
                      }}
                      aria-label={`强调色 ${color}`}
                      aria-pressed={selected}
                      onClick={() => update({ primaryColor: color })}
                    >
                      {selected && <Check className="size-3.5" />}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          <Separator />

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">账户</h3>
            <div className="flex items-center gap-3">
              <Avatar className="size-10">
                <AvatarFallback>
                  <UserRound className="size-4" />
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{props.accountName}</div>
                <div className="truncate text-xs text-muted-foreground">{props.accountEmail}</div>
              </div>
            </div>
            <Button
              variant="destructive"
              className="w-full"
              disabled={props.busy}
              onClick={props.onSignOut}
            >
              <LogOut />
              退出登录
            </Button>
          </section>
        </div>
      </SheetContent>
    </Sheet>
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
