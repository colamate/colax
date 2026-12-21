/**
 * @name textarea.tsx
 * @description 多行文本输入框。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/textarea.module.css'

/** 多行文本输入框。 */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx(styles.textarea, className)} {...props} />
}
