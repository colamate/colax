/**
 * @name label.tsx
 * @description 表单标签；聚焦语义由原生 label + htmlFor 提供。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { forwardRef, type ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/label.module.css'

/** 表单标签；聚焦语义由原生 label + htmlFor 提供。 */
export const Label = forwardRef<HTMLLabelElement, ComponentProps<'label'>>(
  ({ className, ...props }, ref) => (
    <label ref={ref} className={cx('wgt-Label', styles.label, className)} {...props} />
  ),
)
Label.displayName = 'Label'
