/**
 * @name card.tsx
 * @description 内容卡片。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/card.module.css'

/** 内容卡片。 */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx('wgt-Card', styles.card, className)} {...props} />
}

/** 卡片头部。 */
export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.header, className)} {...props} />
}

/** 卡片标题。 */
export function CardTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.title, className)} {...props} />
}

/** 卡片说明。 */
export function CardDescription({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.description, className)} {...props} />
}

/** 卡片内容区。 */
export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.content, className)} {...props} />
}

/** 卡片底部。 */
export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cx(styles.footer, className)} {...props} />
}
