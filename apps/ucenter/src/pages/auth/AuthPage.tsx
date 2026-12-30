/**
 * @name AuthPage.tsx
 * @description 登录/注册入口：注册需先获取 6 位邮箱验证码并随表单一并提交，登录页提供第三方账号入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  isValidEmail,
  isValidPassword,
  isValidVerificationCode,
  listOAuthProviders,
  login,
  normalizeEmail,
  oauthStartUrl,
  register,
  sendRegisterCode,
  sessionFromAuthResult,
  writeAuth,
  type AuthSession,
  type OAuthProvider,
  type OAuthProviderStatus,
} from '@widget/api/api'
import { navigate, safeRedirectTarget } from '@widget/lib/router'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'

import styles from './AuthPage.module.css'

type Tab = 'login' | 'register'

export interface AuthPageProps {
  /** 登录或注册成功后由根组件同步登录态。 */
  onAuthenticated: (session: AuthSession) => void
  /** 登录成功后的站内返回目标。 */
  redirect?: string
}

/** 验证码重发冷却秒数，与后端 60 秒限制一致。 */
const CODE_COOLDOWN_SECONDS = 60

/**
 * 渲染登录与注册视图；注册表单自带发送验证码与验证码输入。
 *
 * @param props 认证回调与返回目标
 * @returns 认证页面
 */
export function AuthPage({ onAuthenticated, redirect }: AuthPageProps) {
  const target = safeRedirectTarget(redirect, '/profile')
  const [tab, setTab] = useState<Tab>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [providers, setProviders] = useState<OAuthProviderStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [sendingCode, setSendingCode] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()
  const canSendCode =
    isValidEmail(email) &&
    isValidPassword(password) &&
    displayName.trim() !== '' &&
    !sendingCode &&
    cooldown === 0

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

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const switchTab = (next: Tab) => {
    setTab(next)
    setError(undefined)
    setNotice(undefined)
  }

  const completeLogin = (result: {
    user: { email: string; id: string }
    tokens: { accessToken: string; refreshToken: string }
  }) => {
    const session = sessionFromAuthResult(result)
    writeAuth(session)
    onAuthenticated(session)
    navigate(target, true)
  }

  const handleSendCode = async () => {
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
    if (displayName.trim() === '') {
      setError('请填写用户名')
      return
    }
    setSendingCode(true)
    try {
      const result = await sendRegisterCode(normalizeEmail(email))
      setCodeSent(true)
      setCooldown(CODE_COOLDOWN_SECONDS)
      setNotice(
        result.verification.delivery === 'console'
          ? '开发模式：验证码已输出到服务端日志，配置 SMTP/Resend 后可投递到邮箱'
          : `验证码已发送至 ${result.verification.email}，10 分钟内有效`,
      )
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setSendingCode(false)
    }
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

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault()
    setError(undefined)
    setNotice(undefined)
    if (displayName.trim() === '') {
      setError('请填写用户名')
      return
    }
    if (!isValidEmail(email)) {
      setError('请输入有效的邮箱地址')
      return
    }
    if (!isValidPassword(password)) {
      setError('密码长度需为 8–128 位')
      return
    }
    if (!codeSent) {
      setError('请先获取邮箱验证码')
      return
    }
    if (!isValidVerificationCode(code)) {
      setError('请输入 6 位数字验证码')
      return
    }
    setLoading(true)
    try {
      const result = await register({
        email: normalizeEmail(email),
        password,
        displayName: displayName.trim(),
        code: code.trim(),
      })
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
        <h1 className={styles.title}>{tab === 'login' ? '登录 Hola 账号' : '注册 Hola 账号'}</h1>
        <p className={styles.subtitle}>
          {tab === 'login'
            ? '统一管理个人资料、邮箱验证与第三方账号绑定'
            : '获取邮箱验证码后完成注册'}
        </p>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="登录与注册">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          className={tab === 'login' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => switchTab('login')}
        >
          登录
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'register'}
          className={tab === 'register' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => switchTab('register')}
        >
          注册
        </button>
      </div>

      {notice === undefined ? null : <Notice tone="info">{notice}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      <form
        className={styles.form}
        onSubmit={tab === 'login' ? handleLogin : handleRegister}
        noValidate
      >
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
        {tab === 'register' ? (
          <>
            <Field htmlFor="auth-name" label="用户名" hint="之后也可在个人中心修改">
              <input
                id="auth-name"
                type="text"
                autoComplete="nickname"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="你的名字"
              />
            </Field>
            <Field htmlFor="auth-password" label="密码" hint="至少 8 位字符">
              <input
                id="auth-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="请输入密码"
              />
            </Field>
            <Field htmlFor="register-code" label="邮箱验证码">
              <div className={styles.codeRow} data-testid="register-code-field">
                <input
                  id="register-code"
                  className={styles.codeInput}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  data-testid="register-code"
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className={styles.codeButton}
                  loading={sendingCode}
                  disabled={!canSendCode}
                  data-testid="send-register-code"
                  onClick={() => void handleSendCode()}
                >
                  <Mail size={16} aria-hidden="true" />
                  {sendingCode
                    ? '发送中…'
                    : cooldown > 0
                      ? `重新发送（${cooldown}s）`
                      : codeSent
                        ? '重新发送验证码'
                        : '发送验证码'}
                </Button>
              </div>
            </Field>
          </>
        ) : (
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
        )}
        <Button type="submit" size="lg" loading={loading} className={styles.full}>
          {tab === 'login' ? '登录' : '注册'}
        </Button>
      </form>

      {tab === 'login' ? (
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
                    window.location.assign(
                      oauthStartUrl(provider as OAuthProvider, 'login', target),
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
      ) : null}
    </section>
  )
}
