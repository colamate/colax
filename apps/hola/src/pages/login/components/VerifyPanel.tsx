/**
 * @name VerifyPanel.tsx
 * @description 邮箱验证码验证阶段：输入 6 位验证码、重发倒计时与返回登录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { Spinner } from '@widget/ui/spinner'
import { api } from '@widget/api/api'
import { describe } from '@widget/lib/describe-error'
import type { VerificationTarget, VerifyValues } from '@pages/login/interface/types'
import styles from '@pages/login/components/VerifyPanel.module.css'

const CODE_PATTERN = /^\d{6}$/

/** 重发冷却秒数，与服务端 60 秒冷却保持一致。 */
export const RESEND_COOLDOWN_SECONDS = 60

/** 邮箱验证阶段表单；验证成功后由外层写入登录态并进入主界面。 */
export function VerifyPanel(props: {
  target: VerificationTarget
  busy: boolean
  error: string | null
  onVerify: (values: VerifyValues) => void
  onBack: () => void
  onRetryOAuth?: () => void
}): ReactElement {
  const { target } = props
  const [code, setCode] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(() =>
    target.reason === 'register' ? RESEND_COOLDOWN_SECONDS : 0,
  )
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)

  // 切换待验证邮箱或来源时重置本地输入与冷却，避免沿用上一个账号的验证码。
  useEffect(() => {
    setCode('')
    setLocalError(null)
    setResent(false)
    setCooldown(target.reason === 'register' ? RESEND_COOLDOWN_SECONDS : 0)
  }, [target.email, target.reason])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const message = localError ?? props.error

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const trimmed = code.trim()
    if (!CODE_PATTERN.test(trimmed)) {
      setLocalError('请输入 6 位数字验证码')
      return
    }
    setLocalError(null)
    props.onVerify({ email: target.email, code: trimmed })
  }

  const resend = async (): Promise<void> => {
    setResending(true)
    setLocalError(null)
    setResent(false)
    try {
      await api.resendVerification(target.email)
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setResent(true)
    } catch (caught: unknown) {
      setLocalError(describe(caught))
    } finally {
      setResending(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate data-testid="verify-form">
      <div className={styles.target}>
        <span className={styles.targetLabel}>验证邮箱</span>
        <span className={styles.targetEmail} data-testid="verify-email">
          {target.email}
        </span>
      </div>
      <p className={styles.hint}>
        {target.reason === 'login'
          ? '该邮箱尚未完成验证，请输入邮件中的 6 位验证码后登录。'
          : '我们已向该邮箱发送 6 位验证码，也可直接打开邮件中的验证链接。'}
      </p>
      <div className={styles.field}>
        <Label htmlFor="verifyCode">6 位验证码</Label>
        <Input
          id="verifyCode"
          name="verifyCode"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          value={code}
          data-testid="verify-code"
          onChange={(event) => setCode(event.target.value)}
        />
      </div>
      <div className={styles.resendRow}>
        <Button
          type="button"
          variant="link"
          size="sm"
          className={styles.resend}
          disabled={cooldown > 0 || resending}
          data-testid="verify-resend"
          onClick={() => void resend()}
        >
          {resending ? (
            <Spinner className={styles.spinner} />
          ) : (
            <RefreshCw className={styles.icon} aria-hidden />
          )}
          {cooldown > 0 ? `重新发送（${cooldown}s）` : '重新发送验证码'}
        </Button>
        {resent && <span className={styles.resent}>验证码已重新发送</span>}
      </div>
      {message !== null && <Alert variant="destructive">{message}</Alert>}
      {props.onRetryOAuth !== undefined && (
        <Button type="button" variant="outline" size="sm" onClick={props.onRetryOAuth}>
          重试第三方登录
        </Button>
      )}
      <Button
        type="submit"
        className={styles.submit}
        disabled={props.busy}
        data-testid="verify-submit"
      >
        {props.busy && <Spinner className={styles.spinner} />}
        {props.busy ? '验证中…' : '验证并登录'}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={styles.back}
        data-testid="verify-back"
        onClick={props.onBack}
      >
        <ArrowLeft className={styles.icon} aria-hidden />
        返回登录
      </Button>
    </form>
  )
}
