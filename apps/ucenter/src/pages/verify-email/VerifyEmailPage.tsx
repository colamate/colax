/**
 * @name VerifyEmailPage.tsx
 * @description 邮件验证链接落地页：按 mode 完成注册验证或换邮箱确认，并提供重发入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'
import { CheckCircle2, Mail } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  confirmEmailChange,
  isValidEmail,
  readAuth,
  resendVerification,
  sessionFromAuthResult,
  verifyEmail,
  writeAuth,
  type AuthSession,
} from '@widget/api/api'
import { navigate } from '@widget/lib/router'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'

import styles from './VerifyEmailPage.module.css'

export interface VerifyEmailPageProps {
  /** 注册验证自动登录时由根组件同步登录态。 */
  onAuthenticated: (session: AuthSession) => void
}

/**
 * 读取查询参数并自动发起验证；失败时保留手动输入与重发入口。
 *
 * @param props 认证回调
 * @returns 邮箱验证落地页
 */
export function VerifyEmailPage({ onAuthenticated }: VerifyEmailPageProps) {
  const params = new URLSearchParams(window.location.search)
  const token = params.get('token') ?? undefined
  const code = params.get('code') ?? undefined
  const email = params.get('email') ?? ''
  const mode = params.get('mode') === 'change_email' ? 'change_email' : 'register'
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('正在验证邮箱，请稍候…')
  const [resendEmail, setResendEmail] = useState(email)
  const [resending, setResending] = useState(false)
  const [resendNotice, setResendNotice] = useState<string | undefined>()

  useEffect(() => {
    let active = true
    let timer: number | undefined

    const fail = (text: string) => {
      if (!active) return
      setStatus('error')
      setMessage(text)
    }

    const run = async () => {
      if (token === undefined && code === undefined) {
        fail('验证链接缺少凭证，请重新发起验证邮件')
        return
      }
      if (mode === 'change_email') {
        const session = readAuth()
        if (session === undefined) {
          fail('确认更换邮箱需要先登录原账号')
          return
        }
        if (!isValidEmail(email)) {
          fail('缺少新邮箱参数，请从验证邮件重新打开链接')
          return
        }
        try {
          await confirmEmailChange({ newEmail: email, token, code })
          if (active) {
            setStatus('success')
            setMessage(`邮箱已更换为 ${email}`)
          }
        } catch (cause) {
          fail(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
        }
        return
      }
      if (!isValidEmail(email)) {
        fail('缺少邮箱参数，请从验证邮件重新打开链接')
        return
      }
      try {
        const result = await verifyEmail({ email: email.trim().toLowerCase(), token, code })
        if (!active) return
        const session = sessionFromAuthResult(result)
        writeAuth(session)
        setStatus('success')
        setMessage('邮箱验证成功，已自动登录')
        onAuthenticated(session)
        timer = window.setTimeout(() => navigate('/profile', true), 900)
      } catch (cause) {
        fail(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
      }
    }

    void run()
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [code, email, mode, onAuthenticated, token])

  const handleResend = async () => {
    setResendNotice(undefined)
    if (!isValidEmail(resendEmail)) {
      setResendNotice('请输入有效的邮箱地址')
      return
    }
    setResending(true)
    try {
      await resendVerification(resendEmail.trim().toLowerCase())
      setResendNotice('验证邮件已重新发送，请查收')
    } catch (cause) {
      setResendNotice(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setResending(false)
    }
  }

  return (
    <section className={styles.card} aria-label="邮箱验证">
      <div className={styles.icon}>
        {status === 'success' ? <CheckCircle2 size={22} /> : <Mail size={22} />}
      </div>
      <h1 className={styles.title}>邮箱验证</h1>
      {status === 'loading' ? <p className={styles.text}>{message}</p> : null}
      {status === 'success' ? <Notice tone="success">{message}</Notice> : null}
      {status === 'error' ? <Notice tone="error">{message}</Notice> : null}

      {status !== 'loading' ? (
        <div className={styles.actions}>
          {mode === 'register' ? (
            <>
              <Field htmlFor="resend-email" label="重发验证邮件">
                <input
                  id="resend-email"
                  type="email"
                  value={resendEmail}
                  onChange={(event) => setResendEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </Field>
              {resendNotice === undefined ? null : <Notice tone="info">{resendNotice}</Notice>}
              <Button variant="secondary" loading={resending} onClick={handleResend}>
                重新发送验证邮件
              </Button>
            </>
          ) : null}
          <Button onClick={() => window.location.assign('/profile')}>进入个人中心</Button>
          <Button variant="ghost" onClick={() => window.location.assign('/')}>
            返回登录
          </Button>
        </div>
      ) : null}
    </section>
  )
}
