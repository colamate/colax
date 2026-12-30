/**
 * @name login.tsx
 * @description Hola 登录 / 注册页；桌面端支持卡片翻转配置 Server 地址。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Settings } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactElement } from 'react'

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
import { VerifyPanel } from '@pages/login/components/VerifyPanel'
import type {
  AuthMode,
  LoginValues,
  VerificationTarget,
  VerifyValues,
} from '@pages/login/interface/types'
import styles from '@pages/login/login.module.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Hola 登录 / 注册 / 邮箱验证页；桌面端支持卡片翻转配置 Server 地址。 */
export function Login(props: {
  busy: boolean
  error: string | null
  verification: VerificationTarget | null
  onSubmit: (mode: AuthMode, values: LoginValues) => void
  onVerify: (values: VerifyValues) => void
  onBackToLogin: () => void
  onRetryOAuth?: () => void
  /** 登录页保存服务器地址后的回调，用于清理旧的连接错误提示。 */
  onServerChange?: () => void
}): ReactElement {
  const [localMode, setLocalMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const mode: AuthMode = props.verification !== null ? 'verify' : localMode
  const isDesktop = platform.name === 'desktop'
  const [serverOpen, setServerOpen] = useState(false)
  const [serverDraft, setServerDraft] = useState(() => readDesktopRuntimeConfig().cloudApiBase)
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverSaving, setServerSaving] = useState(false)
  const frontRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  const [frontHeight, setFrontHeight] = useState<number | undefined>(undefined)
  const [backHeight, setBackHeight] = useState<number | undefined>(undefined)

  const message = localError ?? props.error
  const activeHeight = serverOpen && isDesktop ? backHeight : frontHeight

  useLayoutEffect(() => {
    const front = frontRef.current
    const back = backRef.current
    const measure = (): void => {
      if (front !== null) setFrontHeight(front.offsetHeight)
      if (back !== null) setBackHeight(back.offsetHeight)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    if (front !== null) observer?.observe(front)
    if (back !== null) observer?.observe(back)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [isDesktop])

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
    props.onSubmit(mode, {
      email: email.trim(),
      password,
      ...(displayName.trim() === '' ? {} : { displayName: displayName.trim() }),
    })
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
        <div
          className={styles.cardStage}
          data-testid="login-card-stage"
          style={activeHeight === undefined ? undefined : { height: activeHeight }}
        >
          <div
            className={styles.cardFlip}
            data-testid="login-card-flip"
            data-flipped={serverOpen ? 'true' : 'false'}
          >
            <div
              ref={frontRef}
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
                    <h1 className={styles.title}>
                      {mode === 'verify'
                        ? '验证你的邮箱'
                        : mode === 'login'
                          ? '登录 Hola'
                          : '注册 Hola 账号'}
                    </h1>
                    <p className={styles.subtitle}>
                      {mode === 'verify'
                        ? '完成邮箱验证后即可登录 Hola。'
                        : mode === 'login'
                          ? '使用邮箱与密码继续。'
                          : '创建账号后需验证邮箱才能登录。'}
                    </p>
                  </div>

                  <Tabs
                    value={mode}
                    onValueChange={(value) => {
                      if (value === 'verify') return
                      setLocalMode(value as 'login' | 'register')
                      setLocalError(null)
                      if (props.verification !== null) props.onBackToLogin()
                    }}
                  >
                    <TabsList className={styles.tabs}>
                      <TabsTrigger value="login">登录</TabsTrigger>
                      <TabsTrigger value="register">注册</TabsTrigger>
                      <TabsTrigger value="verify" disabled={props.verification === null}>
                        验证邮箱
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>

                  {mode === 'verify' && props.verification !== null ? (
                    <VerifyPanel
                      target={props.verification}
                      busy={props.busy}
                      error={props.error}
                      onVerify={props.onVerify}
                      onBack={props.onBackToLogin}
                      onRetryOAuth={props.onRetryOAuth}
                    />
                  ) : (
                    <>
                      <form className={styles.form} onSubmit={submit} noValidate>
                        {mode === 'register' && (
                          <div className={styles.field}>
                            <Label htmlFor="displayName">显示名称</Label>
                            <Input
                              id="displayName"
                              name="displayName"
                              autoComplete="nickname"
                              placeholder="可选"
                              value={displayName}
                              onChange={(event) => setDisplayName(event.target.value)}
                            />
                          </div>
                        )}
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
                            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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
                          {props.busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并发送验证码'}
                        </Button>
                      </form>
                      <OAuthButtons />
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            {isDesktop && (
              <div
                ref={backRef}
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
