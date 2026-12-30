/**
 * @name App.tsx
 * @description 应用入口：解析登录态、持久化外观偏好并挂载产品工作台。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { Toaster } from 'sonner'

import { TooltipProvider } from '@widget/ui/tooltip'
import { GlobalLoading } from '@widget/module/global-loading/global-loading'

import { Login } from '@pages/login/login'
import { DesktopRuntimeGate, DesktopSetup } from '@pages/login/desktop-setup'
import type {
  AuthMode,
  LoginValues,
  VerificationTarget,
  VerifyValues,
} from '@pages/login/interface/types'
import { clearOAuthTicket, parseOAuthTicket } from '@pages/login/lib/oauth'
import { Sessions } from '@pages/sessions/sessions'
import { api, AUTH_EXPIRED_EVENT, readAuth } from '@widget/api/api'
import { isEmailNotVerified } from '@widget/api/endpoints/auth'
import type { AuthState, MeResponse } from '@widget/api/interface/auth'
import {
  readPreferences,
  resolveDark,
  writePreferences,
  type Preferences,
} from '@common/config/preferences'
import { accentTokens } from '@common/config/accent'
import { describe } from '@widget/lib/describe-error'
import { I18nProvider } from '@common/i18n'
import { PluginProvider } from '@widget/plugins/react'
import { createSessionPluginRegistry } from '@pages/sessions/plugins'
import { platform } from '@widget/platform'
import { startLocalRuntime } from '@widget/platform/local-runtime'
import { readDesktopRuntimeConfig } from '@widget/platform/runtime-config'

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

interface OAuthTicketState {
  readonly ticket: string
}

function readInitialOAuthTicket(): OAuthTicketState | null {
  if (typeof window === 'undefined') return null
  const found = parseOAuthTicket(window.location.href)
  return found === undefined ? null : { ticket: found.ticket }
}

/** 应用入口：解析登录态、持久化外观偏好并挂载产品工作台。 */
export function App(): ReactElement {
  const [plugins] = useState(createSessionPluginRegistry)
  const [runtimeConfig, setRuntimeConfig] = useState(readDesktopRuntimeConfig)
  const isDesktop = platform.name === 'desktop'
  const needsLocalRuntime = isDesktop && runtimeConfig.initialized && runtimeConfig.mode === 'local'
  const [runtimeState, setRuntimeState] = useState<'ready' | 'starting' | 'error'>(
    needsLocalRuntime ? 'starting' : 'ready',
  )
  const [runtimeError, setRuntimeError] = useState<string | null>(null)
  const [preferences, setPreferences] = useState<Preferences>(() => readPreferences())
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const [auth, setAuth] = useState<AuthState | undefined>(() => readAuth())
  const [account, setAccount] = useState<MeResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [booting, setBooting] = useState(() => readAuth() !== undefined)
  const [error, setError] = useState<string | null>(null)
  const [verification, setVerification] = useState<VerificationTarget | null>(null)
  const [oauthTicket, setOauthTicket] = useState<OAuthTicketState | null>(readInitialOAuthTicket)
  const attemptedTicket = useRef<string | null>(null)

  const consumeOAuthTicket = useCallback(async (ticket: string): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const next = await api.consumeOAuthTicket(ticket)
      setVerification(null)
      setOauthTicket(null)
      setAuth(next)
      clearOAuthTicket()
    } catch (caught: unknown) {
      // 票据一次性消费失败时保留 URL 中的 ticket，让用户可点「重试」。
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (oauthTicket === null || attemptedTicket.current === oauthTicket.ticket) return
    attemptedTicket.current = oauthTicket.ticket
    void consumeOAuthTicket(oauthTicket.ticket)
  }, [oauthTicket, consumeOAuthTicket])

  const startRuntime = useCallback(async (): Promise<void> => {
    const config = readDesktopRuntimeConfig()
    if (platform.name !== 'desktop' || config.mode !== 'local') {
      setRuntimeState('ready')
      return
    }
    setRuntimeState('starting')
    setRuntimeError(null)
    try {
      await startLocalRuntime()
      setRuntimeState('ready')
    } catch (caught: unknown) {
      setRuntimeError(caught instanceof Error ? caught.message : String(caught))
      setRuntimeState('error')
    }
  }, [])

  useEffect(() => {
    if (needsLocalRuntime) {
      void startRuntime()
    } else {
      setRuntimeState('ready')
    }
  }, [needsLocalRuntime, startRuntime])

  const dark = resolveDark(preferences.themeMode, systemDark)

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (event: MediaQueryListEvent): void => setSystemDark(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.holaTheme = dark ? 'dark' : 'light'
    document.documentElement.dataset.holaDensity = preferences.density
    document.documentElement.dataset.holaFont = preferences.fontSize
    document.documentElement.dataset.holaRadius = preferences.radius
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
    // 强调色由偏好驱动，同时派生柔光底与反白文字，避免只换主色导致选中态仍是旧蓝。
    const accent = accentTokens(preferences.primaryColor, dark)
    document.documentElement.style.setProperty('--c-accent', accent.accent)
    document.documentElement.style.setProperty('--c-accent-soft', accent.soft)
    document.documentElement.style.setProperty('--c-accent-fg', accent.fg)
  }, [
    dark,
    preferences.density,
    preferences.fontSize,
    preferences.radius,
    preferences.primaryColor,
  ])

  useEffect(() => {
    const expired = (): void => {
      // 客户端已清 Cookie/localStorage；外壳只需回到登录页并保留返回目标。
      setAuth(undefined)
      setAccount(null)
      setError('登录已过期，请重新登录')
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, expired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, expired)
  }, [])

  useEffect(() => {
    if (runtimeState !== 'ready') {
      return
    }
    if (auth === undefined) {
      setAccount(null)
      setBooting(false)
      return
    }
    let active = true
    setBooting(true)
    api
      .me()
      .then((me) => {
        if (active) setAccount(me)
      })
      .catch((caught: unknown) => {
        if (active) setError(describe(caught))
      })
      .finally(() => {
        if (active) setBooting(false)
      })
    return () => {
      active = false
    }
  }, [auth, runtimeState])

  const changePreferences = (next: Preferences): void => {
    setPreferences(next)
    writePreferences(next)
  }

  const submitAuth = async (mode: AuthMode, values: LoginValues): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      if (mode === 'register') {
        // 注册不再直接下发 token，转入待验证阶段等待邮箱验证码。
        const result = await api.register(values.email, values.password, values.displayName)
        setVerification({ email: result.verification.email, reason: 'register' })
        return
      }
      const next = await api.login(values.email, values.password)
      setVerification(null)
      setOauthTicket(null)
      setAuth(next)
    } catch (caught) {
      if (mode === 'login' && isEmailNotVerified(caught)) {
        setVerification({ email: values.email, reason: 'login' })
        return
      }
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const submitVerification = async (values: VerifyValues): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const next = await api.verifyEmail(values.email, values.code, values.token)
      setVerification(null)
      setOauthTicket(null)
      setAuth(next)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const backToLogin = (): void => {
    setVerification(null)
    setOauthTicket(null)
    setError(null)
    clearOAuthTicket()
  }

  const signOut = async (): Promise<void> => {
    setBusy(true)
    await api.logout()
    setAuth(undefined)
    setAccount(null)
    setVerification(null)
    setOauthTicket(null)
    setBusy(false)
  }

  return (
    <TooltipProvider delayDuration={180}>
      <I18nProvider locale={preferences.locale}>
        {isDesktop && !runtimeConfig.initialized ? (
          <DesktopSetup
            onComplete={(mode) => {
              setRuntimeConfig(readDesktopRuntimeConfig())
              if (mode === 'local') setRuntimeState('starting')
            }}
          />
        ) : needsLocalRuntime && runtimeState !== 'ready' ? (
          <DesktopRuntimeGate
            state={runtimeState === 'error' ? 'error' : 'starting'}
            message={runtimeError ?? undefined}
            onRetry={() => void startRuntime()}
          />
        ) : auth === undefined ? (
          <Login
            busy={busy}
            error={error}
            verification={verification}
            onSubmit={(mode, values) => void submitAuth(mode, values)}
            onVerify={(values) => void submitVerification(values)}
            onBackToLogin={backToLogin}
            onRetryOAuth={
              oauthTicket === null || error === null
                ? undefined
                : () => void consumeOAuthTicket(oauthTicket.ticket)
            }
            onServerChange={() => setError(null)}
          />
        ) : booting && account === null ? (
          <GlobalLoading />
        ) : (
          <PluginProvider registry={plugins}>
            <Sessions
              auth={auth}
              account={account}
              booting={booting}
              busy={busy}
              error={error}
              preferences={preferences}
              onDismissError={() => setError(null)}
              onPreferencesChange={changePreferences}
              onSignOut={() => void signOut()}
            />
          </PluginProvider>
        )}
        <Toaster theme={dark ? 'dark' : 'light'} position="top-center" richColors />
      </I18nProvider>
    </TooltipProvider>
  )
}
