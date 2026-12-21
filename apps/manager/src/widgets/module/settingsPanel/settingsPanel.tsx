/**
 * @name settingsPanel.tsx
 * @description 设置面板：主题相关的三项（外观 / 字号 / 布局）与账户操作集中在这里，
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Check, LogOut, RotateCcw, UserRound } from 'lucide-react'
import type { ReactElement } from 'react'

import { Avatar, AvatarFallback } from '@widget/ui/avatar'
import { Button } from '@widget/ui/button'
import { Separator } from '@widget/ui/separator'
import { Sheet, SheetContent } from '@widget/ui/sheet'
import { cx } from '@widget/lib/cx'
import {
  DENSITY_LABELS,
  FONT_SIZE_LABELS,
  MODE_LABELS,
  PRESET_COLORS,
  type Density,
  type FontScale,
  type ThemeMode,
  type ThemeSettings,
} from '@common/config/themes'
import styles from '@widget/module/settingsPanel/settingsPanel.module.css'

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
        className={props.mobile === true ? styles.sheetBottom : styles.sheetRight}
        footer={
          <div className={styles.footer}>
            <span className={styles.apiBase}>API {props.apiBase}</span>
            <Button variant="ghost" size="sm" onClick={props.onReset}>
              <RotateCcw />
              恢复默认
            </Button>
          </div>
        }
      >
        <div className={styles.page}>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>主题</h3>

            <div className={styles.group}>
              <span className={styles.groupLabel}>外观</span>
              <OptionGroup<ThemeMode>
                value={props.settings.mode}
                onChange={(mode) => update({ mode })}
                options={(['light', 'dark', 'system'] as const).map((value) => ({
                  value,
                  label: MODE_LABELS[value],
                }))}
              />
            </div>

            <div className={styles.group}>
              <span className={styles.groupLabel}>字体大小</span>
              <OptionGroup<FontScale>
                value={props.settings.fontScale}
                onChange={(fontScale) => update({ fontScale })}
                options={(['small', 'standard', 'large'] as const).map((value) => ({
                  value,
                  label: FONT_SIZE_LABELS[value],
                }))}
              />
              <p
                className={styles.previewText}
                style={{ fontSize: FONT_PREVIEW_PX[props.settings.fontScale] }}
              >
                Aa 正文预览
              </p>
            </div>

            <div className={styles.group}>
              <span className={styles.groupLabel}>布局</span>
              <OptionGroup<Density>
                value={props.settings.density}
                onChange={(density) => update({ density })}
                options={(['compact', 'standard', 'relaxed'] as const).map((value) => ({
                  value,
                  label: DENSITY_LABELS[value],
                }))}
              />
              <p className={styles.hint}>紧凑适合数据密集，宽松适合演示与大屏。</p>
            </div>

            <div className={styles.group}>
              <span className={styles.groupLabel}>强调色</span>
              <div className={styles.swatches}>
                {PRESET_COLORS.map((color) => {
                  const selected = props.settings.primaryColor.toLowerCase() === color.toLowerCase()
                  return (
                    <button
                      key={color}
                      type="button"
                      className={styles.swatch}
                      style={{
                        background: color,
                        boxShadow: selected
                          ? `0 0 0 2px var(--c-surface), 0 0 0 4px ${color}`
                          : undefined,
                      }}
                      aria-label={`强调色 ${color}`}
                      aria-pressed={selected}
                      onClick={() => update({ primaryColor: color })}
                    >
                      {selected && <Check />}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          <Separator />

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>账户</h3>
            <div className={styles.accountRow}>
              <Avatar className={styles.accountAvatar}>
                <AvatarFallback>
                  <UserRound />
                </AvatarFallback>
              </Avatar>
              <div className={styles.accountText}>
                <div className={styles.accountName}>{props.accountName}</div>
                <div className={styles.accountEmail}>{props.accountEmail}</div>
              </div>
            </div>
            <Button
              variant="destructive"
              className={styles.signOut}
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
    <div className={styles.options}>
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cx(styles.option, props.value === option.value && styles.optionActive)}
          aria-pressed={props.value === option.value}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
