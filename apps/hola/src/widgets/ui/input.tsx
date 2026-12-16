/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './input.module.css'

/** 标准文本输入框。 */
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx('wgt-Input', styles.input, className)} {...props} />
}
