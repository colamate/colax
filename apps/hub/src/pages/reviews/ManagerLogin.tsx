/**
 * @name ManagerLogin.tsx
 * @description 审核台管理员登录卡片：使用独立 manager JWT，不与用户 Cookie 混用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'

import { loginManager, toManagerSession, type ManagerSession } from '@widget/api/api'
import { describeApiError } from '@widget/lib/error-handling'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'
import page from '@widget/ui/Page.module.css'
import styles from './Reviews.module.css'

export interface ManagerLoginProps {
  /** 登录成功后通知根组件刷新管理员态。 */
  onAuthenticated: (session: ManagerSession) => void
}

/**
 * 渲染管理员登录表单。
 *
 * @param props 登录成功回调
 * @returns 管理员登录卡片
 */
export function ManagerLogin({ onAuthenticated }: ManagerLoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setError(undefined)
    if (email.trim() === '' || password === '') {
      setError('请输入管理员邮箱与密码')
      return
    }
    setLoading(true)
    try {
      const result = await loginManager(email.trim(), password)
      onAuthenticated(toManagerSession(result))
    } catch (caught) {
      setError(describeApiError(caught, { pathname: '/reviews' }))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={styles.loginWrap}>
      <section className={page.panel} aria-label="管理员登录">
        <div className={page.panelHead}>
          <h1 className={page.panelTitle}>
            <ShieldCheck size={18} aria-hidden="true" /> 审核台管理员登录
          </h1>
        </div>
        <p className={page.subtitle}>
          审核与需求分诊复用 Manager 管理员账号，使用独立 JWT，与 Hola 用户登录态严格隔离。
        </p>
        {error === undefined ? null : (
          <div className={page.panel}>
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <form
          className={styles.loginForm}
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Field htmlFor="manager-email" label="管理员邮箱">
            <input
              id="manager-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field htmlFor="manager-password" label="密码">
            <input
              id="manager-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Button type="submit" loading={loading}>
            登录审核台
          </Button>
        </form>
      </section>
    </div>
  )
}
