/**
 * @name login.tsx
 * @description Hola 登录 / 注册页；注册需先获取 6 位邮箱验证码并随表单一并提交，桌面端支持卡片翻转配置 Server 地址。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Settings } from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react'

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
import { describe } from '@widget/lib/describe-error'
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
const CODE_PATTERN = /^\d{6}$/
const CODE_COOLDOWN_SECONDS = 60

/** Hola 登录 / 注册页；桌面端支持卡片翻转配置 Server 地址。 */
export function Login(props: {
  busy: boolean
  error: string | null
  onSendRegisterCode: (email: string) => Promise<unknown>
  onSubmit: (mode: AuthMode, values: LoginValues) => void
  onBackToLogin: () => void
  onRetryOAuth?: () => void
  /** 登录页保存服务器地址后的回调，用于清理旧的连接错误提示。 */
  onServerChange?: () => void
}): ReactElement {
  const [localMode, setLocalMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [sendingCode, setSendingCode] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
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
  const emailValid = EMAIL_PATTERN.test(email.trim())

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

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

  const sendRegisterCode = async (): Promise<void> => {
    if (!emailValid) {
      setLocalError('请输入有效邮箱')
      return
    }
    setLocalError(null)
    setSendingCode(true)
    try {
      await props.onSendRegisterCode(email.trim())
      setCodeSent(true)
      setCooldown(CODE_COOLDOWN_SECONDS)
    } catch (caught: unknown) {
      setLocalError(describe(caught))
    } finally {
      setSendingCode(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!emailValid) {
      setLocalError('请输入有效邮箱')
      return
    }
    if (password.length < 8) {
      setLocalError('密码至少 8 位')
      return
    }
    if (localMode === 'register') {
      if (displayName.trim() === '') {
        setLocalError('请填写用户名')
        return
      }
      if (!codeSent) {
        setLocalError('请先获取邮箱验证码')
        return
      }
      if (!CODE_PATTERN.test(code.trim())) {
        setLocalError('请输入 6 位邮箱验证码')
        return
      }
    }
    setLocalError(null)
    props.onSubmit(localMode, {
      email: email.trim(),
      password,
      ...(localMode === 'register' ? { displayName: displayName.trim(), code: code.trim() } : {}),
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
                      {localMode === 'login' ? '登录 Hola' : '注册 Hola 账号'}
                    </h1>
                    <p className={styles.subtitle}>
                      {localMode === 'login'
                        ? '使用邮箱与密码继续。'
                        : '获取邮箱验证码后完成注册。'}
                    </p>
                  </div>

                  <Tabs
                    value={localMode}
                    onValueChange={(value) => {
                      setLocalMode(value as 'login' | 'register')
                      setLocalError(null)
                      props.onBackToLogin()
                    }}
                  >
                    <TabsList className={styles.tabs}>
                      <TabsTrigger value="login">登录</TabsTrigger>
                      <TabsTrigger value="register">注册</TabsTrigger>
                    </TabsList>
                  </Tabs>

                  <form className={styles.form} onSubmit={submit} noValidate>
                    {localMode === 'register' && (
                      <div className={styles.field}>
                        <Label htmlFor="displayName">用户名</Label>
                        <Input
                          id="displayName"
                          name="displayName"
                          autoComplete="nickname"
                          placeholder="请输入用户名"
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
                        autoComplete={localMode === 'login' ? 'current-password' : 'new-password'}
                        placeholder="至少 8 位"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </div>
                    {localMode === 'register' && (
                      <div className={styles.field} data-testid="register-code-field">
                        <Label htmlFor="register-code">邮箱验证码</Label>
                        <div className={styles.codeRow}>
                          <Input
                            id="register-code"
                            name="code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="6 位验证码"
                            value={code}
                            data-testid="register-code"
                            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            className={styles.codeButton}
                            disabled={!emailValid || sendingCode || cooldown > 0}
                            data-testid="send-register-code"
                            onClick={() => void sendRegisterCode()}
                          >
                            {sendingCode
                              ? '发送中…'
                              : cooldown > 0
                                ? `重新发送（${cooldown}s）`
                                : codeSent
                                  ? '重新发送验证码'
                                  : '发送验证码'}
                          </Button>
                        </div>
                        {codeSent && (
                          <p className={styles.serverHint}>
                            验证码已发送至邮箱，10 分钟内有效；仅最新一条验证码可用。
                          </p>
                        )}
                      </div>
                    )}
                    {message !== null && <Alert variant="destructive">{message}</Alert>}
                    {localMode === 'login' && props.onRetryOAuth !== undefined && (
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
                      {props.busy ? '请稍候…' : localMode === 'login' ? '登录' : '注册'}
                    </Button>
                  </form>
                  {localMode === 'login' && <OAuthButtons />}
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
