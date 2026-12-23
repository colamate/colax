/**
 * @name brand.tsx
 * @description 侧栏与登录页共用的品牌块。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { cx } from '@widget/lib/cx'
import styles from '@widget/module/brand/brand.module.css'

/** 侧栏与登录页共用的品牌块。 */
export function Brand(props: { color?: string; className?: string }) {
  return (
    <div className={cx(styles.brand, props.className)}>
      <span
        className={styles.mark}
        style={props.color === undefined ? undefined : { background: props.color }}
      >
        A
      </span>
      <span className={styles.text}>
        <strong className={styles.name}>Alpha Admin</strong>
        <small className={styles.sub}>Hola 运营管理端</small>
      </span>
    </div>
  )
}
