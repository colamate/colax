/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Separator as BaseSeparator } from '@base-ui/react/separator'
import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './separator.module.css'

/** 分隔线。 */
export function Separator({
  className,
  orientation = 'horizontal',
  ...props
}: ComponentProps<typeof BaseSeparator>) {
  return (
    <BaseSeparator
      orientation={orientation}
      className={cx(
        'wgt-Separator',
        styles.separator,
        orientation === 'horizontal' ? styles.horizontal : styles.vertical,
        className,
      )}
      {...props}
    />
  )
}
