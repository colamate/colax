/**
 * @name button.tsx
 * @description 按钮视觉变体；与设计令牌一一对应。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { forwardRef, type ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/button.module.css'

/** 按钮视觉变体；与设计令牌一一对应。 */
export type ButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
/** 按钮尺寸。 */
export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon' | 'iconSm'

const VARIANT_CLASS = {
  default: styles.default,
  destructive: styles.destructive,
  outline: styles.outline,
  secondary: styles.secondary,
  ghost: styles.ghost,
  link: styles.link,
}

const SIZE_CLASS = {
  default: styles.defaultSize,
  sm: styles.sm,
  lg: styles.lg,
  icon: styles.icon,
  iconSm: styles.iconSm,
}

/**
 * 生成按钮类名，供非 button 元素（如对话框操作）复用。
 *
 * @param variant 视觉变体，默认 default
 * @param size 尺寸，默认 default
 * @param extra 额外类名
 */
export function buttonClass(
  variant: ButtonVariant = 'default',
  size: ButtonSize = 'default',
  extra?: string,
): string {
  return cx('wgt-Button', styles.button, VARIANT_CLASS[variant], SIZE_CLASS[size], extra)
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
}

/** 项目按钮；Base UI 触发器通过 `render={<Button />}` 复用它。 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />
  ),
)
Button.displayName = 'Button'
