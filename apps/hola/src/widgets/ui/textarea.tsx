/**
 * @name textarea.tsx
 * @description 多行文本输入框；转发 ref 支持光标定位与选区恢复。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { forwardRef, type ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/textarea.module.css'

/** 多行文本输入框；转发 ref 支持光标定位与选区恢复。 */
export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea ref={ref} className={cx('wgt-Textarea', styles.textarea, className)} {...props} />
    )
  },
)
