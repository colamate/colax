/**
 * @name spinner.tsx
 * @description 行内加载指示器。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Loader2 } from 'lucide-react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/spinner.module.css'

/** 行内加载指示器。 */
export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2 className={cx('wgt-Spinner', styles.spinner, className)} data-motion-essential="" />
  )
}
