/**
 * @name AuthPage.tsx
 * @description 登录入口：支持 `target` 成功落地地址跳转与第三方账号登录；邮箱注册入口已关闭。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type FormEvent } from 'react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  isValidEmail,
  isValidPassword,
  listOAuthProviders,
  login,
  normalizeEmail,
  oauthStartUrl,
  sessionFromAuthResult,
  writeAuth,
  type AuthSession,
  type OAuthProvider,
  type OAuthProviderStatus,
} from '@widget/api/api'
import { landToLoginTarget, rememberLoginTarget, resolveLoginTarget } from '@widget/lib/router'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'

import styles from './AuthPage.module.css'

export interface AuthPageProps {
  /** 登录成功后由根组件同步登录态。 */
  onAuthenticated: (session: AuthSession) => void
  /** 兼容旧 `redirect` 参数；`target` 查询参数优先。 */
  redirect?: string
}

/**
 * 渲染登录视图；注册 Tab 置灰关闭，登录成功后按 `target` 落地。
 *
 * @param props 认证回调与返回目标
 * @returns 认证页面
 */
export function AuthPage({ onAuthenticated, redirect }: AuthPageProps) {
  const query = new URLSearchParams(window.location.search)
  const target = resolveLoginTarget(query.get('target') ?? redirect, '/profile')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [providers, setProviders] = useState<OAuthProviderStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()

  useEffect(() => {
    let active = true
    listOAuthProviders()
      .then((result) => {
        if (active) setProviders(result.providers)
      })
      .catch(() => {
        // 第三方配置不可用时按钮保持禁用，不影响邮箱登录。
      })
    return () => {
      active = false
    }
  }, [])

  const completeLogin = (result: {
    user: { email: string; id: string }
    tokens: { accessToken: string; refreshToken: string }
  }) => {
    const session = sessionFromAuthResult(result)
    writeAuth(session)
    onAuthenticated(session)
    landToLoginTarget(target)
  }

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault()
    setError(undefined)
    setNotice(undefined)
    if (!isValidEmail(email)) {
      setError('请输入有效的邮箱地址')
      return
    }
    if (!isValidPassword(password)) {
      setError('密码长度需为 8–128 位')
      return
    }
    setLoading(true)
    try {
      const result = await login(normalizeEmail(email), password)
      completeLogin(result)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className={styles.card} aria-label="账号认证">
      <div className={styles.head}>
        <h1 className={styles.title}>登录 Hola 账号</h1>
        <p className={styles.subtitle}>统一管理个人资料、邮箱验证与第三方账号绑定</p>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="登录与注册">
        <button
          type="button"
          role="tab"
          aria-selected
          className={`${styles.tab} ${styles.tabActive}`}
        >
          登录
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={false}
          className={styles.tab}
          disabled
          title="邮箱注册暂未开放"
          data-testid="register-tab"
        >
          注册
        </button>
      </div>

      {notice === undefined ? null : <Notice tone="info">{notice}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      <form className={styles.form} onSubmit={handleLogin} noValidate>
        <Field htmlFor="auth-email" label="邮箱">
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>
        <Field htmlFor="auth-password" label="密码" hint="至少 8 位字符">
          <input
            id="auth-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="请输入密码"
          />
        </Field>
        <Button type="submit" size="lg" loading={loading} className={styles.full}>
          登录
        </Button>
      </form>

      <div className={styles.oauthSection}>
        <div className={styles.divider}>
          <span>或使用第三方账号</span>
        </div>
        <div className={styles.oauthButtons}>
          {(['google', 'github'] as const).map((provider) => {
            const status = providers.find((item) => item.provider === provider)
            const configured = status?.configured === true
            const label = provider === 'google' ? 'Google' : 'GitHub'
            return (
              <Button
                key={provider}
                variant="secondary"
                disabled={!configured}
                title={configured ? undefined : `${label} 登录暂未配置`}
                onClick={() => {
                  rememberLoginTarget(target)
                  window.location.assign(
                    oauthStartUrl(provider as OAuthProvider, 'login', '/profile'),
                  )
                }}
                className={styles.full}
              >
                使用 {label} 继续
              </Button>
            )
          })}
        </div>
        {providers.length > 0 && providers.every((item) => !item.configured) ? (
          <p className={styles.oauthHint}>第三方登录暂未开放，请使用邮箱密码登录</p>
        ) : null}
      </div>
    </section>
  )
}
