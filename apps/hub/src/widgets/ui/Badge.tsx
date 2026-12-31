/**
 * @name Badge.tsx
 * @description Hub 状态与分类徽标：统一语气映射与令牌配色。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactNode } from 'react'

import type { NoticeTone } from '@common/config/labels'

import styles from './Badge.module.css'

export interface BadgeProps {
  /** 视觉语气。 */
  tone?: NoticeTone
  /** 徽标文字。 */
  children: ReactNode
}

/**
 * 渲染紧凑状态徽标。
 *
 * @param props 语气与内容
 * @returns 徽标元素
 */
export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return <span className={[styles.badge, styles[tone]].join(' ')}>{children}</span>
}
