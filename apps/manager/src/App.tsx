/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { ClipboardList, IdCard, Settings, ShieldCheck, UserRound, Users } from 'lucide-react'
import { useEffect, useLayoutEffect, useState, type ReactElement } from 'react'
import { Toaster, toast } from 'sonner'

import { Alert } from '@/widgets/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '@/widgets/ui/avatar'
import { ConfirmDialog } from '@/widgets/ui/confirm-dialog'
import { TooltipProvider } from '@/widgets/ui/tooltip'
import { cn } from '@/widgets/lib/cn'
import { api } from './widgets/api/api'
import { apiBase } from './common/config/api'
import type { AuthTokens, MeResponse } from './widgets/api/interface/auth'
import { Brand } from './widgets/module/brand/brand'
import { SettingsPanel } from './widgets/module/settingsPanel/settingsPanel'
import { describe } from './widgets/lib/describe-error'
import { SESSION_KEY } from './common/config/session'
import { Audit } from './pages/audit/audit'
import { Login } from './pages/login/login'
import { Permissions } from './pages/permissions/permissions'
import { Profile } from './pages/profile/profile'
import { Users as UsersPage } from './pages/users/users'
import {
  applyDocumentTheme,
  DEFAULT_THEME,
  isDark,
  loadTheme,
  saveTheme,
  watchSystemTheme,
  type ThemeSettings,
} from './common/config/themes'

interface StoredSession {
  tokens: AuthTokens
}

type Tab = 'profile' | 'users' | 'permissions' | 'audit'

const MENU_ITEMS: Array<{ key: Tab; icon: ReactElement; label: string }> = [
  { key: 'profile', icon: <IdCard />, label: '个人中心' },
  { key: 'users', icon: <Users />, label: '用户管理' },
  { key: 'permissions', icon: <ShieldCheck />, label: '权限管理' },
  { key: 'audit', icon: <ClipboardList />, label: '审计日志' },
]

const PAGE_SUBTITLE: Record<Tab, string> = {
  profile: '账号信息、角色与权限',
  users: '检索、启停与角色分配',
  permissions: '角色与权限目录',
  audit: '管理端操作记录',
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

/** 管理端入口：主题、登录态与四个业务模块的骨架。 */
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
  const [tab, setTab] = useState<Tab>('profile')
  const [session, setSession] = useState<StoredSession | null>(() => readSession())
  const [me, setMe] = useState<MeResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [booting, setBooting] = useState(() => session !== null)
  const [error, setError] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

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
      setTab('profile')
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

  const currentTitle = MENU_ITEMS.find((item) => item.key === tab)?.label ?? ''
  const accountName = me?.manager.displayName ?? '—'
  const accountEmail = me?.manager.email ?? ''

  const accountButton = (compact: boolean): ReactElement => (
    <button
      type="button"
      className={cn(
        'flex w-full items-center gap-2 rounded-lg p-1.5 text-left transition-colors hover:bg-accent',
        compact && 'w-auto',
      )}
      aria-label="账户与设置"
      aria-expanded={settingsOpen}
      onClick={() => setSettingsOpen(true)}
    >
      <Avatar className="size-8">
        {me?.manager.avatarUrl !== null && me?.manager.avatarUrl !== undefined ? (
          <AvatarImage src={me.manager.avatarUrl} alt="" />
        ) : null}
        <AvatarFallback>
          <UserRound className="size-4" />
        </AvatarFallback>
      </Avatar>
      {!compact && (
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-semibold">{accountName}</span>
          <span className="truncate text-[11px] text-muted-foreground">{accountEmail}</span>
        </span>
      )}
      <Settings className="size-4 shrink-0 text-muted-foreground" />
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

  const nav = (mobile: boolean): ReactElement => (
    <nav className={cn('flex gap-1', mobile ? 'overflow-x-auto px-2 py-1' : 'flex-col px-2')}>
      {MENU_ITEMS.map((item) => (
        <button
          key={item.key}
          type="button"
          className={cn(
            'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors [&_svg]:size-4',
            tab === item.key
              ? 'bg-accent font-medium text-foreground'
              : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
          )}
          onClick={() => {
            setTab(item.key)
            setSettingsOpen(false)
          }}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </nav>
  )

  const content = (
    <>
      {error !== null && (
        <Alert variant="destructive" onClose={() => setError(null)} className="mb-4">
          {error}
        </Alert>
      )}
      {tab === 'profile' && <Profile me={me} loading={loading} />}
      {tab === 'users' && <UsersPage token={session.tokens.accessToken} />}
      {tab === 'permissions' && <Permissions token={session.tokens.accessToken} />}
      {tab === 'audit' && <Audit token={session.tokens.accessToken} />}
    </>
  )

  if (isMobile) {
    return (
      <div className="min-h-dvh bg-background text-foreground">
        <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-card/70 px-4 backdrop-blur-xl">
          <Brand />
          {accountButton(true)}
        </div>
        <div className="border-b border-border">{nav(true)}</div>
        <div className="mx-auto max-w-[1440px] p-4">
          <h1 className="mb-3 text-2xl font-bold tracking-tight">{currentTitle}</h1>
          {content}
        </div>
        {settingsPanel}
        <ConfirmDialog
          open={confirmLogout}
          title="退出当前账号？"
          description="退出后需要重新登录才能继续使用管理端。"
          confirmText="退出登录"
          onOpenChange={setConfirmLogout}
          onConfirm={() => void handleLogout()}
        />
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <aside className="sticky top-0 flex h-dvh w-60 shrink-0 flex-col overflow-hidden border-r border-border bg-card/70 backdrop-blur-xl">
        <div className="px-4 pb-2 pt-4">
          <Brand />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{nav(false)}</div>
        <div className="border-t border-border p-3">{accountButton(false)}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-border bg-background/70 px-6 backdrop-blur-xl">
          <div className="min-w-0">
            <div className="text-[17px] font-semibold tracking-tight">{currentTitle}</div>
            <div className="truncate text-xs text-muted-foreground">{PAGE_SUBTITLE[tab]}</div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
            <span
              className={cn('size-1.5 rounded-full', booting ? 'bg-amber-500' : 'bg-emerald-500')}
            />
            {booting ? '加载中' : '已连接'}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">{content}</main>
      </div>

      {settingsPanel}
      <ConfirmDialog
        open={confirmLogout}
        title="退出当前账号？"
        description="退出后需要重新登录才能继续使用管理端。"
        confirmText="退出登录"
        onOpenChange={setConfirmLogout}
        onConfirm={() => void handleLogout()}
      />
    </div>
  )
}
