/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useState, type FormEvent } from 'react'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/ui/password-input'
import { apiBase } from '../../widgets/apis/client'
import { Brand } from '../../widgets/components/Brand/Brand'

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
    <div className="flex min-h-dvh items-center justify-center bg-background p-6">
      <Card className="w-full max-w-[420px] shadow-lg">
        <CardContent className="space-y-5 p-8">
          <Brand />
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">管理员登录</h1>
            <p className="text-sm text-muted-foreground">
              使用管理端账号登录（与 Hola 产品账号不互通）。
            </p>
          </div>

          <form className="space-y-4" onSubmit={submit} noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="manager-email">邮箱</Label>
              <Input
                id="manager-email"
                autoComplete="username"
                placeholder="admin@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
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
            <Button type="submit" className="w-full" disabled={props.busy}>
              {props.busy ? '请稍候…' : '登录'}
            </Button>
          </form>

          <p className="text-[11px] text-muted-foreground">API：{apiBase}</p>
        </CardContent>
      </Card>
    </div>
  )
}
