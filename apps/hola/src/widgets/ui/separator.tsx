/**
 * @name separator.tsx
 * @description 分隔线。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Separator as BaseSeparator } from '@base-ui/react/separator'
import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/separator.module.css'

/** 分隔线。 */
export function Separator({
  className,
  orientation = 'horizontal',
  ...props
}: ComponentProps<typeof BaseSeparator>) {
  return (
    <BaseSeparator
      orientation={orientation}
      className={cx(
        'wgt-Separator',
        styles.separator,
        orientation === 'horizontal' ? styles.horizontal : styles.vertical,
        className,
      )}
      {...props}
    />
  )
}
