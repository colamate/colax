/**
 * @name password-input.tsx
 * @description 带显隐切换的密码输入框。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'

import { cx } from '@widget/lib/cx'
import { Input } from '@widget/ui/input'
import styles from '@widget/ui/password-input.module.css'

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
