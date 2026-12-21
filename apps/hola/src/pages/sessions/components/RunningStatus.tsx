/**
 * @name RunningStatus.tsx
 * @description 运行中尾部状态：旋转弧 + 呼吸光晕 + 渐变闪光文字。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import styles from '@pages/sessions/components/RunningStatus.module.css'

/**
 * 运行中尾部状态：旋转弧 + 呼吸光晕 + 渐变闪光文字。
 *
 * 动画名在组件自己的 CSS Module 内声明，避免被 CSS Modules 改写后找不到
 * 全局 keyframes；`data-motion-essential` 保证减少动态效果下仍保留必要反馈。
 *
 * @param props.label 已格式化的运行文案（如“正在处理 · 8 秒”）
 */
export function RunningStatus(props: { label: string }): ReactElement {
  return (
    <div
      className={`wgt-RunningStatus ${styles.root}`}
      data-testid="running-status"
      data-motion-essential
    >
      <span className="sr-only" role="status">
        正在处理
      </span>
      <span className={styles.indicator} aria-hidden="true">
        <span className={styles.halo} />
        <span className={styles.core} />
        <span className={styles.arc} data-testid="running-indicator" />
      </span>
      <span
        className={styles.label}
        data-testid="running-label"
        data-text={props.label}
        aria-hidden="true"
      >
        {props.label}
      </span>
    </div>
  )
}
