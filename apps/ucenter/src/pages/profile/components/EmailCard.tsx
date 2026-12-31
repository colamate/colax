/**
 * @name EmailCard.tsx
 * @description 邮箱管理卡：展示验证状态、未验证重发与换邮箱两步校验流程。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState, type FormEvent } from 'react'
import { CheckCircle2, MailWarning } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  confirmEmailChange,
  isValidEmail,
  isValidVerificationCode,
  normalizeEmail,
  requestEmailChange,
  resendVerification,
  type PublicAccount,
} from '@widget/api/api'
import { Button } from '@widget/ui/Button'
import { Field } from '@widget/ui/Field'
import { Notice } from '@widget/ui/Notice'

import styles from '../ProfilePage.module.css'

export interface EmailCardProps {
  /** 当前账号信息（邮箱与验证时间）。 */
  account: PublicAccount
  /** 换邮箱成功后由根组件刷新 /me。 */
  onUpdated: (user: PublicAccount) => void
}

type Step = 'display' | 'change' | 'confirm'

/**
 * 渲染邮箱状态与换邮箱校验流程。
 *
 * @param props 当前账号与刷新回调
 * @returns 邮箱管理卡片
 */
export function EmailCard({ account, onUpdated }: EmailCardProps) {
  const verified = typeof account.emailVerifiedAt === 'string' && account.emailVerifiedAt !== ''
  const [step, setStep] = useState<Step>('display')
  const [newEmail, setNewEmail] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()

  const handleRequest = async (event: FormEvent) => {
    event.preventDefault()
    setError(undefined)
    setNotice(undefined)
    if (!isValidEmail(newEmail)) {
      setError('请输入有效的新邮箱地址')
      return
    }
    const normalized = normalizeEmail(newEmail)
    if (normalized === account.email.toLowerCase()) {
      setError('新邮箱不能与当前邮箱相同')
      return
    }
    setLoading(true)
    try {
      await requestEmailChange(normalized)
      setNewEmail(normalized)
      setCode('')
      setStep('confirm')
      setNotice(`验证码已发送至 ${normalized}，请在 10 分钟内完成确认；原邮箱仍可正常登录`)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = async (event: FormEvent) => {
    event.preventDefault()
    setError(undefined)
    setNotice(undefined)
    if (!isValidVerificationCode(code)) {
      setError('请输入 6 位数字验证码')
      return
    }
    setLoading(true)
    try {
      const result = await confirmEmailChange({ newEmail, code: code.trim() })
      onUpdated(result.user)
      setStep('display')
      setNotice('邮箱已更换并通过验证')
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    setError(undefined)
    setNotice(undefined)
    setLoading(true)
    try {
      await resendVerification(account.email)
      setNotice('验证邮件已重新发送，请查收')
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="email-card-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="email-card-title" className={styles.cardTitle}>
            邮箱管理
          </h2>
          <p className={styles.cardDesc}>换邮箱需通过新邮箱验证码或验证链接确认</p>
        </div>
      </div>

      {notice === undefined ? null : <Notice tone="success">{notice}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      {step === 'display' ? (
        <div className={styles.emailRow}>
          <div className={styles.emailInfo}>
            <span className={styles.emailValue}>{account.email}</span>
            <span className={verified ? styles.badgeSuccess : styles.badgeWarn}>
              {verified ? (
                <CheckCircle2 size={14} aria-hidden="true" />
              ) : (
                <MailWarning size={14} aria-hidden="true" />
              )}
              {verified ? '已验证' : '未验证'}
            </span>
          </div>
          <div className={styles.rowActions}>
            {!verified ? (
              <Button variant="secondary" size="sm" loading={loading} onClick={handleResend}>
                重新发送验证邮件
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setError(undefined)
                setNotice(undefined)
                setNewEmail('')
                setStep('change')
              }}
            >
              更换邮箱
            </Button>
          </div>
        </div>
      ) : step === 'change' ? (
        <form className={styles.form} onSubmit={handleRequest} noValidate>
          <Field htmlFor="new-email" label="新邮箱">
            <input
              id="new-email"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              placeholder="new@example.com"
            />
          </Field>
          <div className={styles.rowActions}>
            <Button type="submit" loading={loading}>
              发送验证码
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setStep('display')
                setError(undefined)
                setNotice(undefined)
              }}
            >
              取消
            </Button>
          </div>
        </form>
      ) : (
        <form className={styles.form} onSubmit={handleConfirm} noValidate>
          <Field
            htmlFor="change-code"
            label="新邮箱 6 位验证码"
            hint="也可点击邮件中的验证链接直接完成更换"
          >
            <input
              id="change-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
            />
          </Field>
          <p className={styles.cardDesc}>验证码已发送至 {newEmail}</p>
          <div className={styles.rowActions}>
            <Button type="submit" loading={loading}>
              确认更换
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setStep('display')
                setError(undefined)
                setNotice(undefined)
              }}
            >
              取消
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
