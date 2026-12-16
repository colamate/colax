/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Switch as BaseSwitch } from '@base-ui/react/switch'
import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './switch.module.css'

/** 开关；白色开启态 + 高对比关闭态。 */
export function Switch({ className, ...props }: ComponentProps<typeof BaseSwitch.Root>) {
  return (
    <BaseSwitch.Root className={cx('wgt-Switch', styles.switch, className)} {...props}>
      <BaseSwitch.Thumb className={styles.thumb} />
    </BaseSwitch.Root>
  )
}
