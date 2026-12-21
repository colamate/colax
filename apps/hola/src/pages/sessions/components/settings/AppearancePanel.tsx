/**
 * @name AppearancePanel.tsx
 * @description 主题色预设：覆盖常用语义色，避免只能依赖取色器。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Separator } from '@widget/ui/separator'
import { cx } from '@widget/lib/cx'
import type { Locale } from '@common/i18n/messages'
import type {
  CollapseTiming,
  Density,
  FoldedReplies,
  FontSize,
  Preferences,
  RadiusScale,
  ThemeMode,
  TranscriptViewMode,
} from '@common/config/preferences'
import styles from '@pages/sessions/components/settings/AppearancePanel.module.css'

/** 主题色预设：覆盖常用语义色，避免只能依赖取色器。 */
const COLOR_SWATCHES: readonly string[] = [
  '#4176e6',
  '#0d9f6e',
  '#e5484d',
  '#d97706',
  '#8b5cf6',
  '#0f1115',
]

/**
 * 外观主题：明暗、主题色、字号、圆角、密度与实时预览。
 * 所有改动即时写入偏好并驱动根节点 `data-hola-*` 属性。
 */
export function AppearancePanel(props: {
  preferences: Preferences
  onChange(next: Preferences): void
}): ReactElement {
  const { preferences } = props
  const patch = (next: Partial<Preferences>): void => props.onChange({ ...preferences, ...next })

  return (
    <div className={`wgt-AppearancePanel ${styles.panel}`}>
      <section className={styles.section}>
        <div className={styles.title}>语言</div>
        <p className={styles.hint}>控制设置与对话界面文案语言。</p>
        <OptionGroup<Locale>
          value={preferences.locale}
          onChange={(locale) => patch({ locale })}
          options={[
            { value: 'zh', label: '简体中文' },
            { value: 'en', label: 'English' },
          ]}
        />
      </section>

      <Separator />

      <section className={styles.section}>
        <div className={styles.title}>主题</div>
        <p className={styles.hint}>跟随系统会随操作系统自动切换明暗。</p>
        <OptionGroup<ThemeMode>
          value={preferences.themeMode}
          onChange={(themeMode) => patch({ themeMode })}
          options={[
            { value: 'light', label: '明亮模式' },
            { value: 'dark', label: '暗黑模式' },
            { value: 'system', label: '跟随系统' },
          ]}
        />
      </section>

      <Separator />

      <section className={styles.section}>
        <div className={styles.title}>主题色</div>
        <p className={styles.hint}>用于按钮、选中态与聚焦描边，可任选预设或自定义色值。</p>
        <div className={styles.swatches}>
          {COLOR_SWATCHES.map((color) => (
            <button
              key={color}
              type="button"
              className={cx(
                styles.swatch,
                preferences.primaryColor.toLowerCase() === color.toLowerCase() &&
                  styles.swatchActive,
              )}
              style={{ backgroundColor: color }}
              aria-label={`主题色 ${color}`}
              aria-pressed={preferences.primaryColor.toLowerCase() === color.toLowerCase()}
              onClick={() => patch({ primaryColor: color })}
            />
          ))}
          <label className={styles.colorPicker}>
            <input
              type="color"
              value={preferences.primaryColor}
              aria-label="自定义主题色"
              onChange={(event) => patch({ primaryColor: event.target.value })}
            />
            <span className={styles.colorPickerText}>自定义</span>
          </label>
        </div>
      </section>

      <Separator />

      <section className={styles.section}>
        <div className={styles.title}>字体大小</div>
        <p className={styles.hint}>只缩放文字层级，不改变控件高度与布局间距。</p>
        <OptionGroup<FontSize>
          value={preferences.fontSize}
          onChange={(fontSize) => patch({ fontSize })}
          options={[
            { value: 'small', label: '小' },
            { value: 'standard', label: '标准' },
            { value: 'large', label: '大' },
          ]}
        />
      </section>

      <section className={styles.section}>
        <div className={styles.title}>圆角</div>
        <p className={styles.hint}>统一调整控件、卡片与弹层的圆角阶梯。</p>
        <OptionGroup<RadiusScale>
          value={preferences.radius}
          onChange={(radius) => patch({ radius })}
          options={[
            { value: 'small', label: '小' },
            { value: 'standard', label: '标准' },
            { value: 'large', label: '大' },
          ]}
        />
      </section>

      <Separator />

      <section className={styles.section}>
        <div className={styles.title}>布局</div>
        <p className={styles.hint}>调整控件高度与留白，长列表更适合紧凑布局。</p>
        <OptionGroup<Density>
          value={preferences.density}
          onChange={(density) => patch({ density })}
          options={[
            { value: 'compact', label: '紧凑' },
            { value: 'standard', label: '标准' },
            { value: 'relaxed', label: '宽松' },
          ]}
        />
      </section>

      <Separator />

      <section className={styles.section}>
        <div className={styles.title}>对话展示</div>
        <p className={styles.hint}>控制思考、工具与过程组在工作轮次中的展示与收起方式。</p>
        <OptionGroup<TranscriptViewMode>
          value={preferences.transcriptMode}
          onChange={(transcriptMode) => patch({ transcriptMode })}
          options={[
            { value: 'compact', label: '精简' },
            { value: 'standard', label: '标准' },
            { value: 'detailed', label: '详细' },
            { value: 'verbose', label: '完全展开' },
          ]}
        />
        <div className={styles.subGroup}>
          <div className={styles.subTitle}>收起时机</div>
          <OptionGroup<CollapseTiming>
            value={preferences.collapseTiming}
            onChange={(collapseTiming) => patch({ collapseTiming })}
            options={[
              { value: 'completion', label: '完成时' },
              { value: 'next-input', label: '下次输入时' },
            ]}
          />
        </div>
        {preferences.transcriptMode !== 'verbose' && (
          <div className={styles.subGroup}>
            <div className={styles.subTitle}>折叠时保留的回复</div>
            <OptionGroup<FoldedReplies>
              value={preferences.foldedReplies}
              onChange={(foldedReplies) => patch({ foldedReplies })}
              options={[
                { value: 'all', label: '全部回复' },
                { value: 'final', label: '仅最终回复' },
              ]}
            />
          </div>
        )}
      </section>

      <Separator />

      <section className={styles.section}>
        <div className={styles.title}>预览</div>
        <div className={styles.preview} data-testid="settings-preview">
          <div className={styles.previewHead}>
            <span className={styles.previewMark}>H</span>
            Hola
          </div>
          <div className={styles.previewAssistant} data-role="assistant">
            这是 AI 回复的排版预览，正文使用系统字体与舒适行高。
          </div>
          <div className={styles.previewUser} data-role="user">
            这是一条用户消息。
          </div>
          <div className={styles.previewComposer} data-role="composer">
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
