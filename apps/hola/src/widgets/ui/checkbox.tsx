/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { Check } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import styles from './checkbox.module.css'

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
