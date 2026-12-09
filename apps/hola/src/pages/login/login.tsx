/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useState, type FormEvent, type ReactElement } from 'react'

import { Alert } from '@/widgets/ui/alert'
import { Button } from '@/widgets/ui/button'
import { Card, CardContent } from '@/widgets/ui/card'
import { Input } from '@/widgets/ui/input'
import { Label } from '@/widgets/ui/label'
import { PasswordInput } from '@/widgets/ui/password-input'
import { Tabs, TabsList, TabsTrigger } from '@/widgets/ui/tabs'
import { Brand } from '../../widgets/module/brand/brand'
import { APP_VERSION } from '../../common/config/app-meta'

import type { AuthMode, LoginValues } from './interface/types'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Hola 登录 / 注册页；客户端只做基本校验，账号规则以服务端为准。 */
export function Login(props: {
  busy: boolean
  error: string | null
  onSubmit: (mode: AuthMode, values: LoginValues) => void
}): ReactElement {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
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
    props.onSubmit(mode, {
      email: email.trim(),
      password,
      ...(displayName.trim() === '' ? {} : { displayName: displayName.trim() }),
    })
  }

  const message = localError ?? props.error

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6">
      <Card className="w-full max-w-[420px] shadow-lg">
        <CardContent className="space-y-5 p-8">
          <div className="space-y-2">
            <Brand />
            <h1 className="text-2xl font-semibold tracking-tight">
              {mode === 'login' ? '登录 Hola' : '注册 Hola 账号'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {mode === 'login' ? '使用邮箱与密码继续。' : '创建一个新账号开始使用产品端。'}
            </p>
          </div>

          <Tabs
            value={mode}
            onValueChange={(value) => {
              setMode(value as AuthMode)
              setLocalError(null)
            }}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">登录</TabsTrigger>
              <TabsTrigger value="register">注册</TabsTrigger>
            </TabsList>
          </Tabs>

          <form className="space-y-4" onSubmit={submit} noValidate>
            {mode === 'register' && (
              <div className="space-y-1.5">
                <Label htmlFor="displayName">显示名称</Label>
                <Input
                  id="displayName"
                  name="displayName"
                  autoComplete="nickname"
                  placeholder="可选"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">邮箱</Label>
              <Input
                id="email"
                name="email"
                autoComplete="username"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">密码</Label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="至少 8 位"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {message !== null && <Alert variant="destructive">{message}</Alert>}
            <Button type="submit" className="w-full" disabled={props.busy}>
              {props.busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录'}
            </Button>
          </form>
        </CardContent>
      </Card>
      <div className="text-[11px] text-muted-foreground">
        Hola <span className="font-mono">v{APP_VERSION}</span>
      </div>
    </div>
  )
}
