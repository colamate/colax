/**
 * @name OAuthCallbackPage.tsx
 * @description 第三方授权回调落地页：用 fragment 票据换取登录态并展示绑定结果。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  consumeOAuthTicket,
  sessionFromAuthResult,
  writeAuth,
  type AuthSession,
} from '@widget/api/api'
import {
  landToLoginTarget,
  safeRedirectTarget,
  takeRememberedLoginTarget,
} from '@widget/lib/router'
import { Button } from '@widget/ui/Button'
import { Notice } from '@widget/ui/Notice'

import styles from './OAuthCallbackPage.module.css'

export interface OAuthCallbackPageProps {
  /** 换取登录态后由根组件同步。 */
  onAuthenticated: (session: AuthSession) => void
  /** 绑定成功时向个人中心传递一次性提示。 */
  onNotice?: (message: string) => void
}

/** 成功提示停留时长，确保 bind 模式用户能看到绑定结果。 */
const SUCCESS_REDIRECT_DELAY_MS = 1800

/**
 * 解析 URL fragment 中的一次性票据并完成登录/绑定闭环。
 *
 * @param props 认证回调
 * @returns OAuth 回调落地页
 */
export function OAuthCallbackPage({ onAuthenticated, onNotice }: OAuthCallbackPageProps) {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const ticket = params.get('ticket') ?? ''
  const provider = params.get('provider') ?? ''
  const mode = params.get('mode') === 'bind' ? 'bind' : 'login'
  const redirect = safeRedirectTarget(params.get('redirect'), '/profile')
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('正在完成第三方账号登录，请稍候…')
  const [landingTarget, setLandingTarget] = useState(redirect)

  useEffect(() => {
    let timer: number | undefined
    let active = true

    const run = async () => {
      if (ticket === '') {
        if (active) {
          setStatus('error')
          setMessage('缺少第三方登录票据，请重新发起授权')
        }
        return
      }
      try {
        const result = await consumeOAuthTicket(ticket)
        if (!active) return
        const session = sessionFromAuthResult(result)
        writeAuth(session)
        onAuthenticated(session)
        const landing = takeRememberedLoginTarget() ?? redirect
        setLandingTarget(landing)
        const providerLabel =
          provider === 'google' ? 'Google' : provider === 'github' ? 'GitHub' : '第三方账号'
        const successText =
          mode === 'bind' ? `${providerLabel} 绑定成功` : '第三方账号登录成功，正在进入个人中心…'
        if (mode === 'bind') onNotice?.(successText)
        setStatus('success')
        setMessage(successText)
        timer = window.setTimeout(() => landToLoginTarget(landing), SUCCESS_REDIRECT_DELAY_MS)
      } catch (cause) {
        if (!active) return
        setStatus('error')
        setMessage(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
      }
    }

    void run()
    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [mode, onAuthenticated, onNotice, provider, redirect, ticket])

  return (
    <section className={styles.card} aria-label="第三方账号回调">
      <div className={styles.icon}>{status === 'success' ? <CheckCircle2 size={22} /> : null}</div>
      <h1 className={styles.title}>第三方账号授权</h1>
      {status === 'loading' ? <p className={styles.text}>{message}</p> : null}
      {status === 'success' ? <Notice tone="success">{message}</Notice> : null}
      {status === 'error' ? <Notice tone="error">{message}</Notice> : null}
      <div className={styles.actions}>
        {status === 'success' ? (
          <Button onClick={() => landToLoginTarget(landingTarget)}>进入个人中心</Button>
        ) : null}
        {status === 'error' ? (
          <>
            <Button variant="secondary" onClick={() => window.location.assign('/')}>
              返回登录
            </Button>
            <Button variant="ghost" onClick={() => window.location.reload()}>
              重试
            </Button>
          </>
        ) : null}
      </div>
    </section>
  )
}
