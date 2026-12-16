/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ReactElement } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './brand.module.css'

/** Hola 字标；颜色继承父级，尺寸随外部类名覆盖。 */
export function Brand(props: { className?: string }): ReactElement {
  return <span className={cx('wgt-Brand', styles.brand, props.className)}>Hola</span>
}
