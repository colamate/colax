/**
 * @name ProfilePage.tsx
 * @description 个人中心主页面：聚合资料、邮箱与第三方账号管理，并统一处理鉴权过期。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'

import { errorMessage } from '@common/config/errors'
import {
  ApiError,
  clearAuth,
  getMe,
  listOAuthProviders,
  type MeResponse,
  type OAuthProviderStatus,
  type PublicAccount,
  type UserProfile,
} from '@widget/api/api'
import { Button } from '@widget/ui/Button'
import { Notice } from '@widget/ui/Notice'

import { EmailCard } from './components/EmailCard'
import { OAuthCard } from './components/OAuthCard'
import { ProfileForm } from './components/ProfileForm'
import styles from './ProfilePage.module.css'

export interface ProfilePageProps {
  /** 401 或登录态缺失时由根组件切回登录页。 */
  onUnauthenticated: () => void
  /** 来自 OAuth 回调（如绑定成功）的一次性提示。 */
  banner?: string
}

/**
 * 加载并渲染个人中心；所有子卡片保存后统一刷新 /me 保持数据一致。
 *
 * @param props 鉴权失效回调与跨页提示
 * @returns 个人中心页面
 */
export function ProfilePage({ onUnauthenticated, banner }: ProfilePageProps) {
  const [me, setMe] = useState<MeResponse | undefined>()
  const [providers, setProviders] = useState<OAuthProviderStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | undefined>()

  const load = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      const [account, oauth] = await Promise.all([getMe(), listOAuthProviders()])
      setMe(account)
      setProviders(oauth.providers)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuth()
        onUnauthenticated()
        return
      }
      setError(cause instanceof ApiError ? cause.displayMessage : errorMessage(undefined))
    } finally {
      setLoading(false)
    }
  }, [onUnauthenticated])

  useEffect(() => {
    void load()
  }, [load])

  const updateAccount = (user: PublicAccount) => {
    setMe((prev) => (prev === undefined ? prev : { ...prev, ...user }))
  }

  const updateProfile = (profile: UserProfile) => {
    setMe((prev) => (prev === undefined ? prev : { ...prev, profile }))
  }

  if (loading && me === undefined) {
    return (
      <div className={styles.page} aria-busy="true">
        <p className={styles.loading}>正在加载个人中心…</p>
      </div>
    )
  }

  if (error !== undefined && me === undefined) {
    return (
      <div className={styles.page}>
        <Notice tone="error">{error}</Notice>
        <Button onClick={() => void load()}>
          <RefreshCw size={16} aria-hidden="true" />
          重试
        </Button>
      </div>
    )
  }

  if (me === undefined) return null

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.pageTitle}>个人中心</h1>
          <p className={styles.pageSubtitle}>{me.email}</p>
        </div>
      </div>

      {banner === undefined ? null : <Notice tone="success">{banner}</Notice>}
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}

      <ProfileForm profile={me.profile} onSaved={(profile) => updateProfile(profile)} />
      <EmailCard account={me} onUpdated={updateAccount} />
      <OAuthCard bindings={me.oauth} providers={providers} onChanged={() => void load()} />
    </div>
  )
}
