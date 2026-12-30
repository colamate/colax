/**
 * @name AuthPage.tsx
 * @description 登录/注册/邮箱验证一体化入口：表单校验、错误码中文提示与第三方登录。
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
  resendVerification,
  sessionFromAuthResult,
  verifyEmail,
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

type Tab = 'login' | 'register' | 'verify'

export interface AuthPageProps {
  /** 登录或验证成功后由根组件同步登录态。 */
  onAuthenticated: (session: AuthSession) => void
  /** 可选的初始验证邮箱（从登录 403 或 URL 带入）。 */
  initialVerifyEmail?: string
  /** 登录成功后的站内返回目标。 */
  redirect?: string
}

/** 邮箱验证倒计时秒数，与后端 60 秒冷却一致。 */
const RESEND_COOLDOWN_SECONDS = 60

/**
 * 渲染登录、注册与邮箱验证视图。
 *
 * @param props 认证回调与初始状态
 * @returns 认证页面
 */
export function AuthPage({ onAuthenticated, initialVerifyEmail, redirect }: AuthPageProps) {
  const target = safeRedirectTarget(redirect, '/profile')
  const [tab, setTab] = useState<Tab>(initialVerifyEmail ? 'verify' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [verifyEmailValue, setVerifyEmailValue] = useState(initialVerifyEmail ?? '')
  const [code, setCode] = useState('')
  const [providers, setProviders] = useState<OAuthProviderStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [resendLoading, setResendLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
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
      if (cause instanceof ApiError && cause.code === 'EMAIL_NOT_VERIFIED') {
        setVerifyEmailValue(normalizeEmail(email))
        setTab('verify')
        setNotice(cause.displayMessage)
        setCooldown(0)
      } else {
        setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = async (event: FormEvent) => {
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
      const result = await register({
        email: normalizeEmail(email),
        password,
        ...(displayName.trim() === '' ? {} : { displayName: displayName.trim() }),
      })
      setVerifyEmailValue(result.verification.email)
      setCode('')
      setTab('verify')
      setNotice(
        `验证邮件已发送至 ${result.verification.email}，请输入 6 位验证码或点击邮件中的链接`,
      )
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  const handleVerify = async (event: FormEvent) => {
    event.preventDefault()
    setError(undefined)
    setNotice(undefined)
    if (!isValidEmail(verifyEmailValue)) {
      setError('请输入有效的邮箱地址')
      return
    }
    if (!isValidVerificationCode(code)) {
      setError('请输入 6 位数字验证码')
      return
    }
    setLoading(true)
    try {
      const result = await verifyEmail({
        email: normalizeEmail(verifyEmailValue),
        code: code.trim(),
      })
      completeLogin(result)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || resendLoading) return
    setError(undefined)
    setNotice(undefined)
    if (!isValidEmail(verifyEmailValue)) {
      setError('请先输入有效的邮箱地址')
      return
    }
    setResendLoading(true)
    try {
      await resendVerification(normalizeEmail(verifyEmailValue))
      setNotice('验证邮件已重新发送，请查收')
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <section className={styles.card} aria-label="账号认证">
      <div className={styles.head}>
        <h1 className={styles.title}>{tab === 'verify' ? '验证你的邮箱' : '登录 Hola 账号'}</h1>
        <p className={styles.subtitle}>
          {tab === 'verify'
            ? '完成邮箱验证后即可进入个人中心与 Hola 工作台'
            : '统一管理个人资料、邮箱验证与第三方账号绑定'}
        </p>
      </div>

      {tab !== 'verify' ? (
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
      ) : null}

      {notice === undefined ? null : <Notice tone="info">{notice}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      {tab === 'verify' ? (
        <form className={styles.form} onSubmit={handleVerify} noValidate>
          <Field htmlFor="verify-email" label="注册邮箱">
            <input
              id="verify-email"
              type="email"
              autoComplete="email"
              value={verifyEmailValue}
              onChange={(event) => setVerifyEmailValue(event.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          <Field
            htmlFor="verify-code"
            label="6 位验证码"
            hint="也可以直接点击邮件中的验证链接完成验证"
          >
            <input
              id="verify-code"
              className={styles.codeInput}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
            />
          </Field>
          <div className={styles.actions}>
            <Button type="submit" loading={loading} className={styles.full}>
              <Mail size={16} aria-hidden="true" />
              验证邮箱并登录
            </Button>
            <Button
              variant="secondary"
              onClick={handleResend}
              loading={resendLoading}
              disabled={cooldown > 0}
              className={styles.full}
            >
              {cooldown > 0 ? `重新发送（${cooldown}s）` : '重新发送验证邮件'}
            </Button>
          </div>
          <button type="button" className={styles.linkButton} onClick={() => switchTab('login')}>
            返回登录
          </button>
        </form>
      ) : (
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
            <Field htmlFor="auth-name" label="用户名" hint="可选，之后也可在个人中心修改">
              <input
                id="auth-name"
                type="text"
                autoComplete="nickname"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="你的名字"
              />
            </Field>
          ) : null}
          <Field htmlFor="auth-password" label="密码" hint="至少 8 位字符">
            <input
              id="auth-password"
              type="password"
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="请输入密码"
            />
          </Field>
          <Button type="submit" size="lg" loading={loading} className={styles.full}>
            {tab === 'login' ? '登录' : '注册并验证邮箱'}
          </Button>
        </form>
      )}

      {tab !== 'verify' ? (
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
            <p className={styles.oauthHint}>
              第三方登录暂未开放，请使用邮箱密码{tab === 'register' ? '注册' : '登录'}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
