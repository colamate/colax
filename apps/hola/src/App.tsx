/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { App as AntdApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, useState, type ReactElement } from 'react'

import { Login, type AuthMode, type LoginValues } from './pages/Login/Login'
import { Sessions } from './pages/Sessions/Sessions'
import { api, readAuth, type AuthState, type MeResponse } from './widgets/apis/client'
import {
  readPreferences,
  resolveDark,
  writePreferences,
  type Preferences,
} from './widgets/constants/preferences'
import { describe } from './widgets/libs/describe-error'
import { themeConfigOf } from './widgets/themes/config'

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** 应用入口：解析登录态、持久化外观偏好并挂载产品工作台。 */
export function App(): ReactElement {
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
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  }, [dark, preferences.density])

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
    <ConfigProvider
      locale={zhCN}
      theme={themeConfigOf({
        dark,
        density: preferences.density,
        primaryColor: preferences.primaryColor,
      })}
    >
      <AntdApp>
        {auth === undefined ? (
          <Login
            busy={busy}
            error={error}
            onSubmit={(mode, values) => void submitAuth(mode, values)}
          />
        ) : (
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
        )}
      </AntdApp>
    </ConfigProvider>
  )
}
