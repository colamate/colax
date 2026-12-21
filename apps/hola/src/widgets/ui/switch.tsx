/**
 * @name switch.tsx
 * @description 开关；白色开启态 + 高对比关闭态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Switch as BaseSwitch } from '@base-ui/react/switch'
import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/switch.module.css'

/** 开关；白色开启态 + 高对比关闭态。 */
export function Switch({ className, ...props }: ComponentProps<typeof BaseSwitch.Root>) {
  return (
    <BaseSwitch.Root className={cx('wgt-Switch', styles.switch, className)} {...props}>
      <BaseSwitch.Thumb className={styles.thumb} />
    </BaseSwitch.Root>
  )
}
