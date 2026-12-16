/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Loader2 } from 'lucide-react'

import { cx } from '@/widgets/lib/cx'
import styles from './spinner.module.css'

/** 行内加载指示器。 */
export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2 className={cx('wgt-Spinner', styles.spinner, className)} data-motion-essential="" />
  )
}
