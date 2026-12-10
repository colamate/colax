/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { cx } from '@/widgets/lib/cx'
import styles from './brand.module.css'

/** 侧栏与登录页共用的品牌块。 */
export function Brand(props: { color?: string; className?: string }) {
  return (
    <div className={cx(styles.brand, props.className)}>
      <span
        className={styles.mark}
        style={props.color === undefined ? undefined : { background: props.color }}
      >
        C
      </span>
      <span className={styles.text}>
        <strong className={styles.name}>Colax</strong>
        <small className={styles.sub}>管理端 · Manager</small>
      </span>
    </div>
  )
}
