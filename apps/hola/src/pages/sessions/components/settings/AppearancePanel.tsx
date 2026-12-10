/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { Separator } from '@/widgets/ui/separator'
import { cx } from '@/widgets/lib/cx'
import type { Density, Preferences, ThemeMode } from '../../../../common/config/preferences'
import styles from './AppearancePanel.module.css'

/** 外观：主题、密度与实时预览。 */
export function AppearancePanel(props: {
  preferences: Preferences
  onChange(next: Preferences): void
}): ReactElement {
  const { preferences } = props
  return (
    <div className={styles.panel}>
      <section className={styles.section}>
        <div className={styles.title}>主题</div>
        <p className={styles.hint}>跟随系统会随操作系统自动切换明暗。</p>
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

      <section className={styles.section}>
        <div className={styles.title}>布局</div>
        <p className={styles.hint}>调整控件高度与留白，长列表更适合紧凑布局。</p>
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

      <section className={styles.section}>
        <div className={styles.title}>预览</div>
        <div className={styles.preview}>
          <div className={styles.previewHead}>
            <span className={styles.previewMark}>H</span>
            Hola
          </div>
          <div className={styles.previewAssistant}>
            这是 AI 回复的排版预览，正文使用系统字体与舒适行高。
          </div>
          <div className={styles.previewUser}>这是一条用户消息。</div>
          <div className={styles.previewComposer}>
            给 Hola 发消息…
            <span className={styles.previewSend}>↑</span>
          </div>
        </div>
      </section>
    </div>
  )
}

/** 三选一分段控件。 */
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
