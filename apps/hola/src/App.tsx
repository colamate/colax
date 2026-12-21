/**
 * @name App.tsx
 * @description 应用入口：解析登录态、持久化外观偏好并挂载产品工作台。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState, type ReactElement } from 'react'
import { Toaster } from 'sonner'

import { TooltipProvider } from '@/widgets/ui/tooltip'
import { GlobalLoading } from './widgets/module/global-loading/global-loading'

import { Login } from './pages/login/login'
import type { AuthMode, LoginValues } from './pages/login/interface/types'
import { Sessions } from './pages/sessions/sessions'
import { api, AUTH_EXPIRED_EVENT, readAuth } from './widgets/api/api'
import type { AuthState, MeResponse } from './widgets/api/interface/auth'
import {
  readPreferences,
  resolveDark,
  writePreferences,
  type Preferences,
} from './common/config/preferences'
import { accentTokens } from './common/config/accent'
import { describe } from './widgets/lib/describe-error'
import { I18nProvider } from './common/i18n'
import { PluginProvider } from './widgets/plugins/react'
import { createSessionPluginRegistry } from './pages/sessions/plugins'

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** 应用入口：解析登录态、持久化外观偏好并挂载产品工作台。 */
export function App(): ReactElement {
  const [plugins] = useState(createSessionPluginRegistry)
  const [preferences, setPreferences] = useState<Preferences>(() => readPreferences())
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const [auth, setAuth] = useState<AuthState | undefined>(() => readAuth())
  const [account, setAccount] = useState<MeResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [booting, setBooting] = useState(() => readAuth() !== undefined)
  const [error, setError] = useState<string | null>(null)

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
  }, [auth])

  const changePreferences = (next: Preferences): void => {
    setPreferences(next)
    writePreferences(next)
  }

  const submitAuth = async (mode: AuthMode, values: LoginValues): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const next =
        mode === 'login'
          ? await api.login(values.email, values.password)
          : await api.register(values.email, values.password, values.displayName)
      setAuth(next)
    } catch (caught) {
      setError(describe(caught))
    } finally {
      setBusy(false)
    }
  }

  const signOut = async (): Promise<void> => {
    setBusy(true)
    await api.logout()
    setAuth(undefined)
    setAccount(null)
    setBusy(false)
  }

  return (
    <TooltipProvider delayDuration={180}>
      <I18nProvider locale={preferences.locale}>
        {auth === undefined ? (
          <Login
            busy={busy}
            error={error}
            onSubmit={(mode, values) => void submitAuth(mode, values)}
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
