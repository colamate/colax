/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'

import { cx } from '@/widgets/lib/cx'
import { Input } from '@/widgets/ui/input'
import styles from './password-input.module.css'

/** 带显隐切换的密码输入框。 */
export function PasswordInput({ className, ...props }: ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className={`wgt-PasswordInput ${styles.wrapper}`}>
      <Input
        type={visible ? 'text' : 'password'}
        className={cx(styles.input, className)}
        {...props}
      />
      <button
        type="button"
        className={styles.toggle}
        aria-label={visible ? '隐藏密码' : '显示密码'}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  )
}
