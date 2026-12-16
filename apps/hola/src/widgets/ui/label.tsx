/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { forwardRef, type ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './label.module.css'

/** 表单标签；聚焦语义由原生 label + htmlFor 提供。 */
export const Label = forwardRef<HTMLLabelElement, ComponentProps<'label'>>(
  ({ className, ...props }, ref) => (
    <label ref={ref} className={cx('wgt-Label', styles.label, className)} {...props} />
  ),
)
Label.displayName = 'Label'
