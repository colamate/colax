/**
 * @name Button.tsx
 * @description Hub 统一按钮原语：主/次/幽灵/危险四态与加载中反馈。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ButtonHTMLAttributes, ReactNode, RefAttributes } from 'react'

import styles from './Button.module.css'

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, RefAttributes<HTMLButtonElement> {
  /** 视觉层级；默认 primary。 */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  /** 控件高度档位；默认 md。 */
  size?: 'sm' | 'md' | 'lg'
  /** 加载中禁用交互并展示繁忙提示。 */
  loading?: boolean
  /** 按钮内容。 */
  children: ReactNode
}

/**
 * 表单与操作区统一按钮。
 *
 * @param props 标准 button 属性与视觉变体
 * @returns 带按压反馈的按钮元素
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ref,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={[styles.button, styles[variant], styles[size], className ?? ''].join(' ')}
      {...rest}
    >
      {children}
    </button>
  )
}
