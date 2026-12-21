/**
 * @name skeleton.tsx
 * @description 加载占位块。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/skeleton.module.css'

/** 加载占位块。 */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cx('wgt-Skeleton', styles.skeleton, className)}
      data-motion-essential=""
      {...props}
    />
  )
}
