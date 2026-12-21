/**
 * @name brand.tsx
 * @description Hola 字标；颜色继承父级，尺寸随外部类名覆盖。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/module/brand/brand.module.css'

/** Hola 字标；颜色继承父级，尺寸随外部类名覆盖。 */
export function Brand(props: { className?: string }): ReactElement {
  return <span className={cx('wgt-Brand', styles.brand, props.className)}>Hola</span>
}
