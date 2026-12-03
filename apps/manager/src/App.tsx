/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { useEffect, useLayoutEffect, useState } from 'react'
import {
  Alert,
  App as AntdApp,
  Avatar,
  ConfigProvider,
  Layout,
  Menu,
  Typography,
  theme,
} from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  AuditOutlined,
  IdcardOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'

import { api, apiBase, type AuthTokens, type MeResponse } from './widgets/apis/client'
import { Brand } from './widgets/components/Brand/Brand'
import { SettingsPanel } from './widgets/components/SettingsPanel/SettingsPanel'
import { describe } from './widgets/libs/describe-error'
import { SESSION_KEY } from './widgets/constants/session'
import { Audit } from './pages/Audit/Audit'
import { Login } from './pages/Login/Login'
import { Permissions } from './pages/Permissions/Permissions'
import { Profile } from './pages/Profile/Profile'
import { Users } from './pages/Users/Users'
import {
  applyDocumentTheme,
  DEFAULT_THEME,
  loadTheme,
  saveTheme,
  themeConfigOf,
  watchSystemTheme,
  type ThemeSettings,
} from './widgets/themes/config'

const { Header, Content, Sider } = Layout

interface StoredSession {
  tokens: AuthTokens
}

type Tab = 'profile' | 'users' | 'permissions' | 'audit'

const MENU_ITEMS = [
  { key: 'profile', icon: <IdcardOutlined />, label: '个人中心' },
  { key: 'users', icon: <TeamOutlined />, label: '用户管理' },
  { key: 'permissions', icon: <SafetyCertificateOutlined />, label: '权限管理' },
  { key: 'audit', icon: <AuditOutlined />, label: '审计日志' },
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

/** Theme provider lives above the app so the whole UI (including login) follows it. */
export function App() {
  const [settings, setSettings] = useState<ThemeSettings>(() => loadTheme())
  const [systemTick, setSystemTick] = useState(0)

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
    <ConfigProvider
      locale={zhCN}
      theme={themeConfigOf(settings)}
      button={{ autoInsertSpace: false }}
    >
      <AntdApp>
        <ManagerApp settings={settings} onThemeChange={setSettings} />
      </AntdApp>
    </ConfigProvider>
  )
}

function ManagerApp(props: {
  settings: ThemeSettings
  onThemeChange: (settings: ThemeSettings) => void
}) {
  const { token } = theme.useToken()
  const { message, modal } = AntdApp.useApp()
  const isMobile = useIsMobile()

  const [tab, setTab] = useState<Tab>('profile')
  const [session, setSession] = useState<StoredSession | null>(() => readSession())
  const [me, setMe] = useState<MeResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [booting, setBooting] = useState(() => session !== null)
  const [error, setError] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const clearSession = () => {
    localStorage.removeItem(SESSION_KEY)
    setSession(null)
    setMe(null)
    setBooting(false)
  }

  const loadMe = async (tokens: AuthTokens) => {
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
        message.warning({ content: '登录状态已失效，请重新登录', key: 'auth-expired' })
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

  const handleLogin = async (email: string, password: string) => {
    setLoading(true)
    setError(null)
    try {
      const result = await api.login(email, password)
      const next: StoredSession = { tokens: result.tokens }
      localStorage.setItem(SESSION_KEY, JSON.stringify(next))
      setSession(next)
      setMe({ manager: result.manager, roles: [], permissions: [] })
      setTab('profile')
      message.success(`欢迎回来，${result.manager.displayName}`)
      void loadMe(result.tokens)
    } catch (caught) {
      setError(describe(caught))
      setLoading(false)
    }
  }

  const handleLogout = async () => {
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

  const confirmLogout = () => {
    modal.confirm({
      title: '退出当前账号？',
      content: '退出后需要重新登录才能继续使用管理端。',
      okText: '退出登录',
      cancelText: '取消',
      okButtonProps: { danger: true },
      centered: true,
      onOk: handleLogout,
    })
  }

  if (session === null) {
    return <Login busy={loading} error={error} onSubmit={handleLogin} />
  }

  const currentTitle = MENU_ITEMS.find((item) => item.key === tab)?.label ?? ''
  // 侧栏/菜单明暗以实际解析结果为准，system 由 antd algorithm 决定。
  const effectiveDark = document.documentElement.dataset.managerTheme === 'dark'
  const accountName = me?.manager.displayName ?? '—'
  const accountEmail = me?.manager.email ?? ''

  const selectTab = (key: string) => {
    setTab(key as Tab)
    setSettingsOpen(false)
  }

  const accountButton = (compact: boolean) => (
    <button
      type="button"
      className={compact ? 'sider-user is-compact' : 'sider-user'}
      aria-label="账户与设置"
      aria-expanded={settingsOpen}
      title="设置"
      onClick={() => setSettingsOpen(true)}
    >
      <Avatar
        size={compact ? 28 : 30}
        icon={<UserOutlined />}
        src={me?.manager.avatarUrl ?? undefined}
      />
      {!compact && (
        <span className="sider-user-text">
          <span className="sider-user-name">{accountName}</span>
          <span className="sider-user-email">{accountEmail}</span>
        </span>
      )}
      <span className="sider-user-gear" aria-hidden="true">
        <SettingOutlined />
      </span>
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
        message.success('已恢复默认外观')
      }}
      onSignOut={() => {
        setSettingsOpen(false)
        confirmLogout()
      }}
    />
  )

  if (isMobile) {
    return (
      <div className="manager-mobile">
        <div className="mobile-bar">
          <Brand color={props.settings.primaryColor} />
          {accountButton(true)}
        </div>
        <Menu
          mode="horizontal"
          className="mobile-menu"
          selectedKeys={[tab]}
          items={MENU_ITEMS}
          onClick={({ key }) => selectTab(key)}
          disabledOverflow
        />
        <div className="mobile-content">
          <h1 className="mobile-page-title">{currentTitle}</h1>
          {error !== null && (
            <Alert
              type="error"
              showIcon
              message={error}
              closable
              onClose={() => setError(null)}
              style={{ marginBottom: 12 }}
            />
          )}
          {tab === 'profile' && <Profile me={me} loading={loading} />}
          {tab === 'users' && <Users token={session.tokens.accessToken} />}
          {tab === 'permissions' && <Permissions token={session.tokens.accessToken} />}
          {tab === 'audit' && <Audit token={session.tokens.accessToken} />}
        </div>
        {settingsPanel}
      </div>
    )
  }

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <Sider width={240} theme={effectiveDark ? 'dark' : 'light'} className="manager-sider">
        <Brand color={props.settings.primaryColor} />

        <Menu
          mode="inline"
          theme={effectiveDark ? 'dark' : 'light'}
          selectedKeys={[tab]}
          items={MENU_ITEMS}
          onClick={({ key }) => selectTab(key)}
        />

        <div className="sider-footer">{accountButton(false)}</div>
      </Sider>

      <Layout style={{ background: 'transparent' }}>
        <Header className="manager-header">
          <div className="header-titles">
            <Typography.Title level={4}>{currentTitle}</Typography.Title>
            <span className="header-subtitle">{PAGE_SUBTITLE[tab]}</span>
          </div>
          <span className={booting ? 'header-status is-loading' : 'header-status'}>
            <span className="header-status-dot" />
            {booting ? '加载中' : '已连接'}
          </span>
        </Header>

        <Content className="manager-content">
          {error !== null && (
            <Alert
              type="error"
              showIcon
              message={error}
              closable
              onClose={() => setError(null)}
              style={{ marginBottom: 16 }}
            />
          )}
          {tab === 'profile' && <Profile me={me} loading={loading} />}
          {tab === 'users' && <Users token={session.tokens.accessToken} />}
          {tab === 'permissions' && <Permissions token={session.tokens.accessToken} />}
          {tab === 'audit' && <Audit token={session.tokens.accessToken} />}
        </Content>
      </Layout>

      {settingsPanel}
    </Layout>
  )
}
