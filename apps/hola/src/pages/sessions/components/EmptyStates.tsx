/**
 * @name EmptyStates.tsx
 * @description 空态：无选中是欢迎（问候 + 输入区 + 建议卡），有选中无消息是会话引导。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement, ReactNode } from 'react'

import { ArrowUpRight, LayoutTemplate } from 'lucide-react'

import { Button } from '@widget/ui/button'
import { SUGGESTIONS } from '@pages/sessions/lib/ui-text'
import styles from '@pages/sessions/components/EmptyStates.module.css'

/**
 * 空态：无选中是欢迎（问候 + 输入区 + 建议卡），有选中无消息是会话引导。
 * 建议卡点击只填入输入框，不直接发送；模版入口走弹窗填写变量后起会话。
 */
export function EmptyStates(props: {
  mode: 'welcome' | 'selected'
  selectedTitle?: string
  composer?: ReactNode
  onUseSuggestion: (text: string) => void
  onOpenTemplates?: () => void
}): ReactElement {
  const suggestions = (extra?: string): ReactElement => (
    <button
      key={extra}
      type="button"
      className={styles.suggestion}
      onClick={() => props.onUseSuggestion(extra ?? '')}
    >
      <span className={styles.suggestionText}>{extra}</span>
      <ArrowUpRight className={styles.suggestionIcon} />
    </button>
  )

  if (props.mode === 'welcome') {
    return (
      <div className={`wgt-EmptyStates ${styles.welcome}`}>
        <div className={styles.welcomeInner}>
          <div className={styles.intro}>
            <span className={styles.mark}>H</span>
            <h1 className={styles.title}>今天想推进什么？</h1>
            <p className={styles.hint}>
              描述任务、贴一段代码，或从左侧工作区继续。第一条消息发送后才会创建会话。
            </p>
            {props.onOpenTemplates !== undefined && (
              <Button
                variant="outline"
                size="sm"
                className={styles.templateAction}
                data-testid="open-template-dialog-empty"
                onClick={props.onOpenTemplates}
              >
                <LayoutTemplate aria-hidden="true" />
                从模版开始
              </Button>
            )}
          </div>
          {props.composer}
          <div className={styles.suggestions}>{SUGGESTIONS.map((item) => suggestions(item))}</div>
        </div>
      </div>
    )
  }

  return (
    <div className={`wgt-EmptyStates ${styles.selected}`}>
      <span className={`${styles.mark} ${styles.markSmall}`}>H</span>
      <h2 className={styles.selectedTitle}>开始和 {props.selectedTitle ?? '新对话'} 对话</h2>
      <p className={styles.selectedHint}>
        消息由 DeepSeek Harness 运行时生成，目录使用会话配置的工作区。
      </p>
      <div className={styles.selectedSuggestions}>
        {SUGGESTIONS.map((item) => suggestions(item))}
      </div>
    </div>
  )
}
