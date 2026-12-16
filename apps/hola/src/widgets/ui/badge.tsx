/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './badge.module.css'

/** 标签视觉变体。 */
export type BadgeVariant = 'default' | 'secondary' | 'outline' | 'success' | 'destructive'

const VARIANT_CLASS = {
  default: styles.default,
  secondary: styles.secondary,
  outline: styles.outline,
  success: styles.success,
  destructive: styles.destructive,
}

/** 状态 / 分类标签。 */
export function Badge({
  className,
  variant = 'default',
  ...props
}: ComponentProps<'span'> & { variant?: BadgeVariant }) {
  return (
    <span className={cx('wgt-Badge', styles.badge, VARIANT_CLASS[variant], className)} {...props} />
  )
}
