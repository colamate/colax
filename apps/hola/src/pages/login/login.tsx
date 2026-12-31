/**
 * @name login.tsx
 * @description Hola 登录页（邮箱注册入口已关闭）；桌面端支持卡片翻转配置 Server 地址。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Settings } from 'lucide-react'
import { useState, type FormEvent, type ReactElement } from 'react'

import { Alert } from '@widget/ui/alert'
import { Button } from '@widget/ui/button'
import { Card, CardContent } from '@widget/ui/card'
import { Input } from '@widget/ui/input'
import { Label } from '@widget/ui/label'
import { PasswordInput } from '@widget/ui/password-input'
import { Tabs, TabsList, TabsTrigger } from '@widget/ui/tabs'
import { Spinner } from '@widget/ui/spinner'
import { Brand } from '@widget/module/brand/brand'
import { APP_VERSION } from '@common/config/app-meta'
import { cx } from '@widget/lib/cx'
import { platform } from '@widget/platform'
import { startLocalRuntime } from '@widget/platform/local-runtime'
import {
  normalizeBaseUrl,
  readDesktopRuntimeConfig,
  writeDesktopRuntimeConfig,
} from '@widget/platform/runtime-config'

import { OAuthButtons } from '@pages/login/components/OAuthButtons'
import type { AuthMode, LoginValues } from '@pages/login/interface/types'
import styles from '@pages/login/login.module.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Hola 登录页；邮箱注册入口置灰关闭，桌面端支持卡片翻转配置 Server 地址。 */
export function Login(props: {
  busy: boolean
  error: string | null
  onSubmit: (mode: AuthMode, values: LoginValues) => void
  onRetryOAuth?: () => void
  /** 登录页保存服务器地址后的回调，用于清理旧的连接错误提示。 */
  onServerChange?: () => void
}): ReactElement {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const isDesktop = platform.name === 'desktop'
  const [serverOpen, setServerOpen] = useState(false)
  const [serverDraft, setServerDraft] = useState(() => readDesktopRuntimeConfig().cloudApiBase)
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverSaving, setServerSaving] = useState(false)

  const message = localError ?? props.error

  const changeServerOpen = (open: boolean): void => {
    setServerOpen(open)
    if (open) {
      setServerDraft(readDesktopRuntimeConfig().cloudApiBase)
      setServerError(null)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) {
      setLocalError('请输入有效邮箱')
      return
    }
    if (password.length < 8) {
      setLocalError('密码至少 8 位')
      return
    }
    setLocalError(null)
    props.onSubmit('login', { email: email.trim(), password })
  }

  const saveServer = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    const normalized = normalizeBaseUrl(serverDraft)
    if (normalized === undefined) {
      setServerError('请输入有效的服务器地址（以 http:// 或 https:// 开头）')
      return
    }
    setServerError(null)
    setServerSaving(true)
    try {
      writeDesktopRuntimeConfig({ cloudApiBase: normalized })
      // 本地版本的 sidecar 启动时固定了云端认证地址，修改后需要按新地址重启。
      if (platform.storageMode === 'local') {
        await startLocalRuntime()
      }
      props.onServerChange?.()
      setServerOpen(false)
    } catch (caught: unknown) {
      setServerError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setServerSaving(false)
    }
  }

  return (
    <div className={`compt-Login ${styles.page}`}>
      <div className={styles.cardViewport} data-testid="login-card" data-flipped={serverOpen}>
        <div className={styles.cardStage} data-testid="login-card-stage">
          <div
            className={styles.cardFlip}
            data-testid="login-card-flip"
            data-flipped={serverOpen ? 'true' : 'false'}
          >
            <div
              className={cx(styles.face, styles.faceFront)}
              aria-hidden={serverOpen}
              inert={serverOpen}
            >
              <Card className={styles.card}>
                <CardContent className={styles.body}>
                  <div className={styles.intro}>
                    <div className={styles.introHead}>
                      <Brand />
                      {isDesktop && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={styles.serverTrigger}
                          data-testid="login-server-settings"
                          onClick={() => changeServerOpen(true)}
                        >
                          <Settings className={styles.serverTriggerIcon} aria-hidden />
                          服务器设置
                        </Button>
                      )}
                    </div>
                    <h1 className={styles.title}>登录 Hola</h1>
                    <p className={styles.subtitle}>使用邮箱与密码继续。</p>
                  </div>

                  <Tabs value="login">
                    <TabsList className={styles.tabs}>
                      <TabsTrigger value="login">登录</TabsTrigger>
                      <TabsTrigger
                        value="register"
                        disabled
                        title="邮箱注册暂未开放"
                        data-testid="register-tab"
                      >
                        注册（暂未开放）
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>

                  <form className={styles.form} onSubmit={submit} noValidate>
                    <div className={styles.field}>
                      <Label htmlFor="email">邮箱</Label>
                      <Input
                        id="email"
                        name="email"
                        autoComplete="username"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </div>
                    <div className={styles.field}>
                      <Label htmlFor="password">密码</Label>
                      <PasswordInput
                        id="password"
                        name="password"
                        autoComplete="current-password"
                        placeholder="至少 8 位"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </div>
                    {message !== null && <Alert variant="destructive">{message}</Alert>}
                    {props.onRetryOAuth !== undefined && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={props.onRetryOAuth}
                      >
                        重试第三方登录
                      </Button>
                    )}
                    <Button type="submit" className={styles.submit} disabled={props.busy}>
                      {props.busy && <Spinner className={styles.submitSpinner} />}
                      {props.busy ? '请稍候…' : '登录'}
                    </Button>
                  </form>
                  <OAuthButtons />
                </CardContent>
              </Card>
            </div>

            {isDesktop && (
              <div
                className={cx(styles.face, styles.faceBack)}
                data-testid="login-server-back"
                aria-hidden={!serverOpen}
                inert={!serverOpen}
              >
                <Card className={styles.card}>
                  <CardContent className={styles.body}>
                    <div className={styles.intro}>
                      <div className={styles.introHead}>
                        <Brand />
                        <span className={styles.backLabel}>服务器设置</span>
                      </div>
                      <h1 className={styles.title}>配置 Server 地址</h1>
                      <p className={styles.subtitle}>
                        登录、注册与云端会话都会使用该地址；本地版本也会通过它完成云端认证。
                      </p>
                    </div>
                    <form
                      className={styles.form}
                      onSubmit={(event) => void saveServer(event)}
                      noValidate
                    >
                      <div className={styles.field}>
                        <Label htmlFor="loginServerUrl">服务器地址</Label>
                        <Input
                          id="loginServerUrl"
                          name="serverUrl"
                          placeholder="https://api.colamuse.com"
                          autoComplete="url"
                          value={serverDraft}
                          data-testid="login-server-input"
                          onChange={(event) => setServerDraft(event.target.value)}
                        />
                        <p className={styles.serverHint}>
                          仅支持 http:// 或 https:// 地址；保存后立即生效，无需重启应用。
                        </p>
                      </div>
                      {serverError !== null && <Alert variant="destructive">{serverError}</Alert>}
                      <div className={styles.dialogActions}>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={serverSaving}
                          data-testid="login-server-cancel"
                          onClick={() => changeServerOpen(false)}
                        >
                          返回登录
                        </Button>
                        <Button
                          type="submit"
                          disabled={serverSaving}
                          data-testid="login-server-save"
                        >
                          {serverSaving ? '保存中…' : '保存并使用'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className={styles.version}>
        Hola <span className={styles.versionMono}>v{APP_VERSION}</span>
      </div>
    </div>
  )
}
