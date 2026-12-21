/**
 * @name global-loading.tsx
 * @description 全屏加载态：应用启动、恢复登录态或等待首屏数据时使用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Spinner } from '@widget/ui/spinner'
import styles from '@widget/module/global-loading/global-loading.module.css'

/**
 * 全屏加载态：应用启动、恢复登录态或等待首屏数据时使用。
 * 只用旋转指示器，不放置静态品牌图。
 *
 * @param props.label 可读的加载文案
 * @returns 全屏加载
 */
export function GlobalLoading(props: { label?: string }): ReactElement {
  return (
    <div className={`wgt-GlobalLoading ${styles.root}`} role="status" aria-live="polite">
      <Spinner className={styles.spinner} />
      <span className={styles.label}>{props.label ?? '正在加载 Hola…'}</span>
    </div>
  )
}
