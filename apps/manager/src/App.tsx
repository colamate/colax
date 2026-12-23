/**
 * @name App.tsx
 * @description Alpha Admin 入口：顶栏一级菜单（首页｜Hola｜权限管理）、Hola 三级菜单与业务模块。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Settings, UserRound } from 'lucide-react'
import { useEffect, useLayoutEffect, useState, type ReactElement } from 'react'
import { Toaster, toast } from 'sonner'

import { Alert } from '@widget/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '@widget/ui/avatar'
import { ConfirmDialog } from '@widget/ui/confirm-dialog'
import { TooltipProvider } from '@widget/ui/tooltip'
import { cx } from '@widget/lib/cx'
import { api } from '@widget/api/api'
import { apiBase } from '@common/config/api'
import type { AuthTokens, MeResponse } from '@widget/api/interface/auth'
import { Brand } from '@widget/module/brand/brand'
import { HolaNav } from '@widget/module/nav/holaNav'
import { ManagerSidebar } from '@widget/module/sidebar/managerSidebar'
import { SettingsPanel } from '@widget/module/settingsPanel/settingsPanel'
import { describe } from '@widget/lib/describe-error'
import styles from '@/App.module.css'
import { SESSION_KEY } from '@common/config/session'
import {
  DEFAULT_HOLA_PAGE,
  PRIMARY_NAV,
  primaryPageMeta,
  parseSidebarCollapsed,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from '@common/config/navigation'
import {
  canonicalRedirect,
  holaPageHref,
  matchManagerRoute,
  parsePermissionsTab,
  permissionsHref,
  ROUTE_PATHS,
  type PermissionsTab,
} from '@common/config/routes'
import { navigate, useManagerLocation } from '@common/config/router'
import { Login } from '@pages/login/login'
import { Permissions } from '@pages/permissions/permissions'
import { Profile } from '@pages/profile/profile'
import { Users as UsersPage } from '@pages/users/users'
import { SessionDashboard } from '@pages/hola/sessions/SessionDashboard'
import { SessionLogs } from '@pages/hola/sessions/SessionLogs'
import { OperatorDashboard } from '@pages/hola/operators/OperatorDashboard'
import { OperatorsPanel } from '@pages/hola/operators/OperatorsPanel'
import {
  applyDocumentTheme,
  DEFAULT_THEME,
  isDark,
  loadTheme,
  saveTheme,
  watchSystemTheme,
  type ThemeSettings,
} from '@common/config/themes'

interface StoredSession {
  tokens: AuthTokens
}

function readSession(): StoredSession | null {
  const raw = localStorage.getItem(SESSION_KEY)
  if (raw === null) {
    return null
  }
  try {
    const parsed = JSON.parse(raw) as StoredSession
    return typeof parsed?.tokens?.accessToken === 'string' ? parsed : null
  } catch {
    return null
  }
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const listener = (event: MediaQueryListEvent): void => setMobile(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])
  return mobile
}

/** Alpha Admin 入口：主题、登录态与一级/二级/三级菜单骨架。 */
export function App(): ReactElement {
  const [settings, setSettings] = useState<ThemeSettings>(() => loadTheme())
  const [systemTick, setSystemTick] = useState(0)
  const dark = isDark(settings.mode)

  useLayoutEffect(() => {
    saveTheme(settings)
    applyDocumentTheme(settings)
  }, [settings, systemTick])

  useEffect(() => {
    if (settings.mode !== 'system') {
      return
    }
    return watchSystemTheme(() => setSystemTick((tick) => tick + 1))
  }, [settings.mode])

  return (
    <TooltipProvider delayDuration={180}>
      <ManagerApp settings={settings} onThemeChange={setSettings} />
      <Toaster theme={dark ? 'dark' : 'light'} position="top-center" richColors />
    </TooltipProvider>
  )
}

function ManagerApp(props: {
  settings: ThemeSettings
  onThemeChange: (settings: ThemeSettings) => void
}): ReactElement {
  const isMobile = useIsMobile()
  const location = useManagerLocation()
  const route = matchManagerRoute(location.pathname) ?? {
    primary: 'home' as const,
    holaPage: DEFAULT_HOLA_PAGE,
  }
  const primary = route.primary
  const holaPage = route.holaPage
  const permissionsTab = parsePermissionsTab(new URLSearchParams(location.search).get('tab'))
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return parseSidebarCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY))
    } catch {
      return false
    }
  })
  const [session, setSession] = useState<StoredSession | null>(() => readSession())
  const [me, setMe] = useState<MeResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [booting, setBooting] = useState(() => session !== null)
  const [error, setError] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  useEffect(() => {
    const redirect = canonicalRedirect(location.pathname, location.search)
    if (redirect !== null) navigate(redirect, { replace: true })
  }, [location.pathname, location.search])

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(sidebarCollapsed))
    } catch {
      // 存储不可用时仅保留当前会话内折叠状态。
    }
  }, [sidebarCollapsed])

  const clearSession = (): void => {
    localStorage.removeItem(SESSION_KEY)
    setSession(null)
    setMe(null)
    setBooting(false)
  }

  const loadMe = async (tokens: AuthTokens): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      setMe(await api.me(tokens.accessToken))
    } catch (caught) {
      clearSession()
      const unauthorized =
        typeof caught === 'object' &&
        caught !== null &&
        ('status' in caught || 'code' in caught) &&
        ((caught as { status?: number }).status === 401 ||
          (caught as { code?: string }).code === 'ACCOUNT_MISSING')
      if (unauthorized) {
        toast.warning('登录状态已失效，请重新登录')
      } else {
        setError(describe(caught))
      }
    } finally {
      setLoading(false)
      setBooting(false)
    }
  }

  useEffect(() => {
    if (session !== null) {
      void loadMe(session.tokens)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  const handleLogin = async (email: string, password: string): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const result = await api.login(email, password)
      const next: StoredSession = { tokens: result.tokens }
      localStorage.setItem(SESSION_KEY, JSON.stringify(next))
      setSession(next)
      setMe({ manager: result.manager, roles: [], permissions: [] })
      const redirect = canonicalRedirect(window.location.pathname, window.location.search)
      if (redirect !== null) navigate(redirect, { replace: true })
      toast.success(`欢迎回来，${result.manager.displayName}`)
      void loadMe(result.tokens)
    } catch (caught) {
      setError(describe(caught))
      setLoading(false)
    }
  }

  const handleLogout = async (): Promise<void> => {
    const refreshToken = session?.tokens.refreshToken
    setSettingsOpen(false)
    clearSession()
    setError(null)
    if (refreshToken !== undefined) {
      try {
        await api.logout(refreshToken)
      } catch {
        // 本地已登出，远端撤销失败不阻塞用户。
      }
    }
  }

  if (session === null) {
    return <Login busy={loading} error={error} onSubmit={handleLogin} />
  }

  const meta = primaryPageMeta(primary, holaPage)
  const accountName = me?.manager.displayName ?? '—'
  const accountEmail = me?.manager.email ?? ''
  const token = session.tokens.accessToken

  const accountButton = (compact: boolean): ReactElement => (
    <button
      type="button"
      className={cx(styles.accountButton, compact && styles.accountCompact)}
      aria-label="账户与设置"
      aria-expanded={settingsOpen}
      data-testid="account-menu"
      onClick={() => setSettingsOpen(true)}
    >
      <Avatar className={styles.accountAvatar}>
        {me?.manager.avatarUrl !== null && me?.manager.avatarUrl !== undefined ? (
          <AvatarImage src={me.manager.avatarUrl} alt="" />
        ) : null}
        <AvatarFallback>
          <UserRound />
        </AvatarFallback>
      </Avatar>
      {!compact && (
        <span className={styles.accountText}>
          <span className={styles.accountName}>{accountName}</span>
          <span className={styles.accountEmail}>{accountEmail}</span>
        </span>
      )}
      <Settings className={styles.accountIcon} />
    </button>
  )

  const settingsPanel = (
    <SettingsPanel
      open={settingsOpen}
      settings={props.settings}
      accountName={accountName}
      accountEmail={accountEmail}
      apiBase={apiBase}
      mobile={isMobile}
      onClose={() => setSettingsOpen(false)}
      onChange={props.onThemeChange}
      onReset={() => {
        props.onThemeChange(DEFAULT_THEME)
        toast.success('已恢复默认外观')
      }}
      onSignOut={() => {
        setSettingsOpen(false)
        setConfirmLogout(true)
      }}
    />
  )

  const primaryNav = (
    <nav className={styles.primaryNav} aria-label="主导航">
      {PRIMARY_NAV.map((item) => (
        <button
          key={item.key}
          type="button"
          className={cx(styles.primaryNavItem, primary === item.key && styles.primaryNavActive)}
          aria-current={primary === item.key ? 'page' : undefined}
          data-testid={`primary-nav-${item.key}`}
          onClick={() => {
            setSettingsOpen(false)
            if (item.key === 'home') navigate(ROUTE_PATHS.home)
            else if (item.key === 'permissions') navigate(permissionsHref('roles'))
            else navigate(holaPageHref(DEFAULT_HOLA_PAGE))
          }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  )

  const content = (
    <>
      {error !== null && (
        <Alert variant="destructive" onClose={() => setError(null)} className={styles.banner}>
          {error}
        </Alert>
      )}
      {primary === 'home' && <Profile me={me} loading={loading} />}
      {primary === 'permissions' && (
        <Permissions
          token={token}
          tab={permissionsTab}
          onTabChange={(tab: PermissionsTab) => navigate(permissionsHref(tab))}
        />
      )}
      {primary === 'hola' && holaPage === 'session-dashboard' && <SessionDashboard token={token} />}
      {primary === 'hola' && holaPage === 'session-logs' && <SessionLogs token={token} />}
      {primary === 'hola' && holaPage === 'operator-dashboard' && (
        <OperatorDashboard token={token} />
      )}
      {primary === 'hola' && holaPage === 'operators' && <OperatorsPanel token={token} />}
      {primary === 'hola' && holaPage === 'user-query' && <UsersPage token={token} />}
    </>
  )

  const statusDot = (
    <span className={styles.connection} data-testid="connection-state">
      <span
        className={cx(styles.dot, booting ? styles.dotBooting : styles.dotReady)}
        data-motion-essential={booting ? '' : undefined}
      />
      {booting ? '加载中' : '已连接'}
    </span>
  )

  const logoutDialog = (
    <ConfirmDialog
      open={confirmLogout}
      title="退出当前账号？"
      description="退出后需要重新登录才能继续使用 Alpha Admin。"
      confirmText="退出登录"
      onOpenChange={setConfirmLogout}
      onConfirm={() => void handleLogout()}
    />
  )

  if (isMobile) {
    return (
      <div className={styles.mobileShell}>
        <header className={styles.mobileTop}>
          <Brand />
          {accountButton(true)}
        </header>
        <div className={styles.mobilePrimary}>{primaryNav}</div>
        {primary === 'hola' && (
          <div className={styles.mobileSubNav}>
            <HolaNav active={holaPage} onSelect={(page) => navigate(holaPageHref(page))} mobile />
          </div>
        )}
        <main className={styles.mobileBody}>
          <div className={styles.content}>
            <div className={styles.pageHead}>
              <h1 className={styles.pageTitle}>{meta.title}</h1>
              <p className={styles.pageSubtitle}>{meta.subtitle}</p>
            </div>
            {content}
          </div>
        </main>
        {settingsPanel}
        {logoutDialog}
      </div>
    )
  }

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brandWrap}>
          <Brand />
        </div>
        {primaryNav}
        <div className={styles.topbarRight}>{statusDot}</div>
      </header>
      <div className={styles.body}>
        <ManagerSidebar
          primary={primary}
          holaPage={holaPage}
          permissionsTab={permissionsTab}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
          onSelectHome={() => navigate(ROUTE_PATHS.home)}
          onSelectHolaPage={(page) => navigate(holaPageHref(page))}
          onSelectPermissionsTab={(tab) => navigate(permissionsHref(tab))}
          accountSlot={accountButton(sidebarCollapsed)}
        />
        <main className={styles.main}>
          <div className={styles.content}>
            <div className={styles.pageHead}>
              <h1 className={styles.pageTitle}>{meta.title}</h1>
              <p className={styles.pageSubtitle}>{meta.subtitle}</p>
            </div>
            {content}
          </div>
        </main>
      </div>
      {settingsPanel}
      {logoutDialog}
    </div>
  )
}
