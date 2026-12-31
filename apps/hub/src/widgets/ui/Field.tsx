/**
 * @name Field.tsx
 * @description Hub 表单字段容器：标签、辅助说明与就地错误文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactNode } from 'react'

import styles from './Field.module.css'

export interface FieldProps {
  /** 关联控件 id，保证点击标签可聚焦。 */
  htmlFor?: string
  /** 字段名称。 */
  label: string
  /** 可选辅助说明。 */
  hint?: string
  /** 字段级错误；存在时以 danger 色就地展示。 */
  error?: string
  /** 表单控件。 */
  children: ReactNode
}

/**
 * 渲染带无障碍标签的错误感知字段。
 *
 * @param props 标签、说明、错误与子控件
 * @returns 字段容器
 */
export function Field({ htmlFor, label, hint, error, children }: FieldProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error === undefined ? (
        hint === undefined ? null : (
          <p className={styles.hint}>{hint}</p>
        )
      ) : (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
