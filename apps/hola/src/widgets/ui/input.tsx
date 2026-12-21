/**
 * @name input.tsx
 * @description 标准文本输入框。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/input.module.css'

/** 标准文本输入框。 */
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx('wgt-Input', styles.input, className)} {...props} />
}
