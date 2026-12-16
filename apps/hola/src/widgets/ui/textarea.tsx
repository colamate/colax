/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './textarea.module.css'

/** 多行文本输入框。 */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx('wgt-Textarea', styles.textarea, className)} {...props} />
}
