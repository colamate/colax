/**
 * @name avatar.tsx
 * @description 圆形头像；无图片时显示 `AvatarFallback`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Avatar as BaseAvatar } from '@base-ui/react/avatar'
import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/avatar.module.css'

/** 圆形头像；无图片时显示 `AvatarFallback`。 */
export function Avatar({ className, ...props }: ComponentProps<typeof BaseAvatar.Root>) {
  return <BaseAvatar.Root className={cx('wgt-Avatar', styles.avatar, className)} {...props} />
}

/** 头像图片。 */
export function AvatarImage({ className, ...props }: ComponentProps<typeof BaseAvatar.Image>) {
  return <BaseAvatar.Image className={cx(styles.image, className)} {...props} />
}

/** 头像占位（文字或图标）。 */
export function AvatarFallback({
  className,
  ...props
}: ComponentProps<typeof BaseAvatar.Fallback>) {
  return <BaseAvatar.Fallback className={cx(styles.fallback, className)} {...props} />
}
