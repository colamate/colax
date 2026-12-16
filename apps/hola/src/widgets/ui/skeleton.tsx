/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './skeleton.module.css'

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
