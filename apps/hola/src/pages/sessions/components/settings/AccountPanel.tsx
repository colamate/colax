/**
 * @name AccountPanel.tsx
 * @description 用户中心：身份、邮箱验证状态、第三方绑定、个人中心入口与退出登录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ExternalLink, LogOut, UserRound } from 'lucide-react'
import type { MouseEvent, ReactElement } from 'react'

import { Avatar, AvatarFallback } from '@widget/ui/avatar'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { cx } from '@widget/lib/cx'
import type { Account, OAuthBinding, OAuthProviderId } from '@widget/api/interface/auth'
import { platform } from '@widget/platform'
import { UCENTER_PROFILE_URL, UCENTER_VERIFY_URL } from '@common/config/ucenter'
import styles from '@pages/sessions/components/settings/AccountPanel.module.css'

const OAUTH_LABELS: readonly { readonly provider: OAuthProviderId; readonly label: string }[] = [
  { provider: 'google', label: 'Google 绑定' },
  { provider: 'github', label: 'GitHub 绑定' },
]

/** 从 `/me` 的 oauth 列表中读取指定供应商绑定状态。 */
export function oauthBindingOf(
  bindings: readonly OAuthBinding[] | undefined,
  provider: OAuthProviderId,
): OAuthBinding | undefined {
  return bindings?.find((item) => item.provider === provider)
}

/** 判断账号是否已完成邮箱验证。 */
export function isEmailVerified(account: Account | null): boolean {
  return typeof account?.emailVerifiedAt === 'string' && account.emailVerifiedAt !== ''
}

/** 外链统一走平台适配器，桌面 WebView 与浏览器行为保持一致。 */
function openExternal(url: string) {
  return (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault()
    platform.openUrl(url)
  }
}

/** 用户中心：身份、邮箱验证状态、第三方绑定、个人中心入口与退出登录。 */
export function AccountPanel(props: {
  account: Account | null
  email: string
  onSignOut(): void
}): ReactElement {
  const verified = isEmailVerified(props.account)
  const bindings = props.account?.oauth

  return (
    <div className={`wgt-AccountPanel ${styles.panel}`}>
      <div className={styles.profile}>
        <Avatar className={styles.avatar}>
          <AvatarFallback>
            <UserRound />
          </AvatarFallback>
        </Avatar>
        <div className={styles.identity}>
          <div className={styles.name}>{props.account?.displayName ?? 'Hola 用户'}</div>
          <div className={styles.email}>{props.email}</div>
        </div>
      </div>

      <Card className={styles.metaCard}>
        <CardContent className={styles.metaBody}>
          <MetaRow label="用户 ID" value={props.account?.id ?? '—'} mono />
          <MetaRow
            label="账号状态"
            value={props.account?.status === 'active' ? '正常' : '已停用'}
          />
          <MetaRow
            label="邮箱验证"
            value={verified ? '已验证' : '未验证'}
            tone={verified ? 'success' : 'warn'}
            testId="account-email-verified"
            extra={
              verified ? undefined : (
                <a
                  className={styles.verifyLink}
                  href={UCENTER_VERIFY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="account-verify-link"
                  onClick={openExternal(UCENTER_VERIFY_URL)}
                >
                  前往验证
                </a>
              )
            }
          />
          {OAUTH_LABELS.map(({ provider, label }) => {
            const connected = oauthBindingOf(bindings, provider)?.connected === true
            return (
              <MetaRow
                key={provider}
                label={label}
                value={connected ? '已绑定' : '未绑定'}
                tone={connected ? 'success' : undefined}
                testId={`account-oauth-${provider}`}
              />
            )
          })}
          <MetaRow
            label="注册时间"
            value={
              props.account === null
                ? '—'
                : new Date(props.account.createdAt).toLocaleString('zh-CN')
            }
          />
        </CardContent>
      </Card>

      <a
        className={styles.ucenterLink}
        href={UCENTER_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="account-ucenter-link"
        onClick={openExternal(UCENTER_PROFILE_URL)}
      >
        管理个人资料 / 账号安全
        <ExternalLink className={styles.externalIcon} aria-hidden />
      </a>

      <Button variant="outline" className={styles.signOut} onClick={props.onSignOut}>
        <LogOut />
        退出登录
      </Button>
    </div>
  )
}

function MetaRow(props: {
  label: string
  value: string
  mono?: boolean
  tone?: 'success' | 'warn'
  testId?: string
  extra?: ReactElement
}): ReactElement {
  return (
    <div className={styles.metaRow}>
      <span className={styles.metaLabel}>{props.label}</span>
      <span
        className={cx(
          styles.metaValue,
          props.mono === true && styles.mono,
          props.tone === 'success' && styles.success,
          props.tone === 'warn' && styles.warn,
        )}
        title={props.value}
        data-testid={props.testId}
      >
        {props.value}
      </span>
      {props.extra}
    </div>
  )
}
