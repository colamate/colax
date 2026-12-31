/**
 * @name OAuthCard.tsx
 * @description 第三方账号管理卡：展示 Google/GitHub 绑定状态、发起绑定与二次确认解绑。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useState } from 'react'
import { Link2, Unlink } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  oauthStartUrl,
  unbindOAuth,
  type OAuthBinding,
  type OAuthProvider,
  type OAuthProviderStatus,
} from '@widget/api/api'
import { Button } from '@widget/ui/Button'
import { Notice } from '@widget/ui/Notice'

import styles from '../ProfilePage.module.css'

export interface OAuthCardProps {
  /** 当前账号的第三方绑定列表。 */
  bindings: OAuthBinding[]
  /** 服务端 provider 配置状态；决定绑定按钮是否可用。 */
  providers: OAuthProviderStatus[]
  /** 解绑成功后由根组件刷新 /me。 */
  onChanged: () => void
}

const LABELS: Record<OAuthProvider, string> = { google: 'Google', github: 'GitHub' }

/**
 * 渲染第三方绑定状态与操作；解绑使用内联二次确认避免误触。
 *
 * @param props 绑定列表、配置状态与刷新回调
 * @returns 第三方账号管理卡片
 */
export function OAuthCard({ bindings, providers, onChanged }: OAuthCardProps) {
  const [confirming, setConfirming] = useState<OAuthProvider | undefined>()
  const [loading, setLoading] = useState<OAuthProvider | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [notice, setNotice] = useState<string | undefined>()

  const handleUnbind = async (provider: OAuthProvider) => {
    setError(undefined)
    setNotice(undefined)
    setLoading(provider)
    try {
      await unbindOAuth(provider)
      setConfirming(undefined)
      setNotice(`已解绑 ${LABELS[provider]}`)
      onChanged()
    } catch (cause) {
      setConfirming(undefined)
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(undefined)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="oauth-card-title">
      <div className={styles.cardHead}>
        <div>
          <h2 id="oauth-card-title" className={styles.cardTitle}>
            第三方账号
          </h2>
          <p className={styles.cardDesc}>绑定第三方账号后可直接快捷登录；至少保留一种登录方式</p>
        </div>
      </div>

      {notice === undefined ? null : <Notice tone="success">{notice}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      <div className={styles.oauthList}>
        {(['google', 'github'] as const).map((provider) => {
          const binding = bindings.find((item) => item.provider === provider)
          const configured =
            providers.find((item) => item.provider === provider)?.configured ?? true
          const connected = binding?.connected === true
          const label = LABELS[provider]
          return (
            <div className={styles.oauthRow} key={provider}>
              <div className={styles.oauthInfo}>
                <span className={styles.oauthName}>{label}</span>
                <span className={connected ? styles.badgeSuccess : styles.badgeNeutral}>
                  {connected ? '已绑定' : '未绑定'}
                </span>
                {connected && binding?.email !== null && binding?.email !== undefined ? (
                  <span className={styles.oauthEmail}>{binding.email}</span>
                ) : null}
              </div>
              {!configured ? (
                <span className={styles.oauthHint}>暂未开放</span>
              ) : confirming === provider ? (
                <div className={styles.rowActions}>
                  <span className={styles.confirmText}>确认解绑 {label}？</span>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={loading === provider}
                    onClick={() => void handleUnbind(provider)}
                  >
                    确认解绑
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(undefined)}>
                    取消
                  </Button>
                </div>
              ) : connected ? (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`解绑 ${label}`}
                  onClick={() => {
                    setError(undefined)
                    setNotice(undefined)
                    setConfirming(provider)
                  }}
                >
                  <Unlink size={16} aria-hidden="true" />
                  解绑
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`绑定 ${label}`}
                  onClick={() =>
                    window.location.assign(oauthStartUrl(provider, 'bind', '/profile'))
                  }
                >
                  <Link2 size={16} aria-hidden="true" />
                  绑定
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
