/**
 * @name SessionViewTabs.tsx
 * @description 会话主视图：对话或运行轨迹。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { MessageSquare, Route } from 'lucide-react'
import type { ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@pages/sessions/components/SessionViewTabs.module.css'

/** 会话主视图：对话或运行轨迹。 */
export type SessionView = 'chat' | 'trajectory'

/**
 * 会话视图切换：对话 / 轨迹。
 *
 * @param props.value 当前视图
 * @param props.onChange 切换视图
 * @returns 视图标签栏
 */
export function SessionViewTabs(props: {
  value: SessionView
  onChange: (value: SessionView) => void
}): ReactElement {
  return (
    <div className={cx('wgt-SessionViewTabs', styles.root)} role="tablist" aria-label="会话视图">
      <button
        type="button"
        role="tab"
        aria-selected={props.value === 'chat'}
        className={cx(styles.tab, props.value === 'chat' && styles.tabActive)}
        onClick={() => props.onChange('chat')}
      >
        <MessageSquare />
        对话
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={props.value === 'trajectory'}
        className={cx(styles.tab, props.value === 'trajectory' && styles.tabActive)}
        onClick={() => props.onChange('trajectory')}
      >
        <Route />
        轨迹
      </button>
    </div>
  )
}
