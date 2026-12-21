/**
 * @name checkbox.tsx
 * @description 复选框；Base UI 通过 `data-checked` / `data-unchecked` 暴露状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Check } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import styles from '@widget/ui/checkbox.module.css'

/** 复选框；Base UI 通过 `data-checked` / `data-unchecked` 暴露状态。 */
export function Checkbox({ className, ...props }: ComponentProps<typeof BaseCheckbox.Root>) {
  return (
    <BaseCheckbox.Root className={cx('wgt-Checkbox', styles.checkbox, className)} {...props}>
      <BaseCheckbox.Indicator className={styles.indicator}>
        <Check />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  )
}
