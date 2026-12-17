/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { forwardRef, type ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './textarea.module.css'

/** 多行文本输入框；转发 ref 支持光标定位与选区恢复。 */
export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea ref={ref} className={cx('wgt-Textarea', styles.textarea, className)} {...props} />
    )
  },
)
