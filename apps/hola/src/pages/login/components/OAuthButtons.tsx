/**
 * @name OAuthButtons.tsx
 * @description 第三方登录入口：按服务端配置呈现 Google / GitHub 按钮与未配置提示。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'

import { Button } from '@widget/ui/button'
import { api } from '@widget/api/api'
import type { OAuthProviderId, OAuthProviderInfo } from '@widget/api/interface/auth'
import { oauthStartUrl } from '@widget/api/endpoints/auth'
import { describe } from '@widget/lib/describe-error'
import { platform } from '@widget/platform'
import { readLoginTarget, rememberLoginTarget } from '@pages/login/lib/target'
import styles from '@pages/login/components/OAuthButtons.module.css'

const PROVIDERS: readonly { readonly id: OAuthProviderId; readonly label: string }[] = [
  { id: 'google', label: 'Google' },
  { id: 'github', label: 'GitHub' },
]

/** 跳转到云端第三方授权入口，并记住登录成功后的 target 落地地址。 */
function startOAuth(provider: OAuthProviderId): void {
  rememberLoginTarget(readLoginTarget())
  platform.openUrl(oauthStartUrl(provider, 'login', '/'))
}

/** 第三方登录按钮组；未配置的供应商保持可见但禁用，并给出原因。 */
export function OAuthButtons(): ReactElement {
  const [providers, setProviders] = useState<readonly OAuthProviderInfo[]>([])
  const [unavailable, setUnavailable] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api
      .oauthProviders()
      .then((items) => {
        if (active) setProviders(items)
      })
      .catch((caught: unknown) => {
        if (active) setUnavailable(describe(caught))
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className={styles.group} data-testid="oauth-providers">
      <div className={styles.divider}>
        <span>或使用第三方账号</span>
      </div>
      <div className={styles.buttons}>
        {PROVIDERS.map(({ id, label }) => {
          const info = providers.find((item) => item.provider === id)
          const configured = info?.configured === true
          return (
            <div key={id} className={styles.item}>
              <Button
                type="button"
                variant="outline"
                className={styles.button}
                disabled={!configured}
                data-testid={`oauth-${id}`}
                title={configured ? `使用 ${label} 登录` : `${label} 登录暂未配置`}
                onClick={() => startOAuth(id)}
              >
                {id === 'google' ? (
                  <svg
                    viewBox="0 0 24 24"
                    className={styles.icon}
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12.24 10.29v3.24h5.86a5.01 5.01 0 0 1-2.17 3.29v2.73h3.51c2.05-1.89 3.23-4.67 3.23-7.98 0-.78-.07-1.53-.2-2.25H12.24z" />
                    <path d="M12 21.6c2.94 0 5.4-.97 7.2-2.64l-3.51-2.73c-.97.65-2.21 1.03-3.69 1.03-2.84 0-5.25-1.92-6.11-4.5H2.27v2.82A10.8 10.8 0 0 0 12 21.6z" />
                    <path d="M5.89 12.76a6.48 6.48 0 0 1 0-4.13V5.81H2.27a10.8 10.8 0 0 0 0 9.69l3.62-2.74z" />
                    <path d="M12 5.74c1.6 0 3.04.55 4.17 1.63l3.13-3.13A10.38 10.38 0 0 0 12 2.4a10.8 10.8 0 0 0-9.73 6.04l3.62 2.82C6.75 7.66 9.16 5.74 12 5.74z" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    className={styles.icon}
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.89 1.57 2.34 1.12 2.91.86.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.35 9.35 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.02 10.02 0 0 0 22 12.25C22 6.58 17.52 2 12 2z" />
                  </svg>
                )}
                使用 {label} 登录
              </Button>
              {!configured && <span className={styles.hint}>{label} 未配置</span>}
            </div>
          )
        })}
      </div>
      {unavailable !== null && <p className={styles.error}>{unavailable}</p>}
    </div>
  )
}
