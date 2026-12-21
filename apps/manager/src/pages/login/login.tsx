/**
 * @name login.tsx
 * @description 管理端登录页；管理端账号与 Hola 产品账号不互通。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type FormEvent } from 'react'

import { Alert } from '@/widgets/ui/alert'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { Input } from '@/widgets/ui/input'
import { Label } from '@/widgets/ui/label'
import { PasswordInput } from '@/widgets/ui/password-input'
import { apiBase } from '../../common/config/api'
import { Brand } from '../../widgets/module/brand/brand'
import styles from './login.module.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 管理端登录页；管理端账号与 Hola 产品账号不互通。 */
export function Login(props: {
  busy: boolean
  error: string | null
  onSubmit: (email: string, password: string) => Promise<void>
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) {
      setLocalError('请输入有效邮箱')
      return
    }
    if (password.length < 8) {
      setLocalError('密码至少 8 位')
      return
    }
    setLocalError(null)
    void props.onSubmit(email.trim(), password)
  }

  const message = localError ?? props.error

  return (
    <div className={styles.page}>
      <Card className={styles.card}>
        <CardContent className={styles.body}>
          <Brand />
          <div className={styles.intro}>
            <h1 className={styles.title}>管理员登录</h1>
            <p className={styles.subtitle}>使用管理端账号登录（与 Hola 产品账号不互通）。</p>
          </div>

          <form className={styles.form} onSubmit={submit} noValidate>
            <div className={styles.field}>
              <Label htmlFor="manager-email">邮箱</Label>
              <Input
                id="manager-email"
                autoComplete="username"
                placeholder="admin@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className={styles.field}>
              <Label htmlFor="manager-password">密码</Label>
              <PasswordInput
                id="manager-password"
                autoComplete="current-password"
                placeholder="至少 8 位"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {message !== null && <Alert variant="destructive">{message}</Alert>}
            <Button type="submit" className={styles.submit} disabled={props.busy}>
              {props.busy ? '请稍候…' : '登录'}
            </Button>
          </form>

          <p className={styles.apiBase}>API：{apiBase}</p>
        </CardContent>
      </Card>
    </div>
  )
}
