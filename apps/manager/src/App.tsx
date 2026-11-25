import { useEffect, useState } from 'react'
import {
  Alert,
  App as AntdApp,
  Avatar,
  Button,
  ConfigProvider,
  Layout,
  Menu,
  Space,
  Tag,
  Typography,
  theme,
} from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  AuditOutlined,
  IdcardOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'

import { api, apiBase, type AuthTokens, type MeResponse } from './widgets/apis/client'
import { Brand } from './widgets/components/Brand/Brand'
import { ThemeSwitcher } from './widgets/components/ThemeSwitcher/ThemeSwitcher'
import { describe } from './widgets/libs/describe-error'
import { SESSION_KEY } from './widgets/constants/session'
import { Audit } from './pages/Audit/Audit'
import { Login } from './pages/Login/Login'
import { Permissions } from './pages/Permissions/Permissions'
import { Profile } from './pages/Profile/Profile'
import { Users } from './pages/Users/Users'
import {
  isDark,
  loadTheme,
  saveTheme,
  themeConfigOf,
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

/** Theme provider lives above the app so the whole UI (including login) follows it. */
export function App() {
  const [settings, setSettings] = useState<ThemeSettings>(() => loadTheme())

  useEffect(() => {
    saveTheme(settings)
    document.documentElement.dataset.managerTheme = isDark(settings.preset) ? 'dark' : 'light'
  }, [settings])

  return (
    <ConfigProvider locale={zhCN} theme={themeConfigOf(settings)}>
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
  const { message } = AntdApp.useApp()

  const [tab, setTab] = useState<Tab>('profile')
  const [session, setSession] = useState<StoredSession | null>(() => readSession())
  const [me, setMe] = useState<MeResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [booting, setBooting] = useState(() => session !== null)
  const [error, setError] = useState<string | null>(null)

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
  const dark = isDark(props.settings.preset)

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <Sider
        width={224}
        theme={dark ? 'dark' : 'light'}
        className="manager-sider"
        style={{ borderInlineEnd: `1px solid ${token.colorBorderSecondary}` }}
      >
        <Brand color={props.settings.primaryColor} />

        <Menu
          mode="inline"
          theme={dark ? 'dark' : 'light'}
          selectedKeys={[tab]}
          items={MENU_ITEMS}
          onClick={({ key }) => setTab(key as Tab)}
          style={{ background: 'transparent', borderInlineEnd: 'none' }}
        />

        <div className="sider-footer">
          <div className="sider-account">
            <Avatar size="small" icon={<UserOutlined />} />
            <div>
              <div className="sider-account-name">{me?.manager.displayName ?? '—'}</div>
              <div className="sider-account-email">{me?.manager.email ?? ''}</div>
            </div>
          </div>
          <Space size={4} wrap>
            <ThemeSwitcher settings={props.settings} onChange={props.onThemeChange} />
            <Button type="text" icon={<LogoutOutlined />} onClick={() => void handleLogout()}>
              退出
            </Button>
          </Space>
        </div>
      </Sider>

      <Layout>
        <Header className="manager-header">
          <Typography.Title level={4} style={{ margin: 0 }}>
            {currentTitle}
          </Typography.Title>
          <Space>
            {booting ? <Tag color="processing">加载中…</Tag> : <Tag color="success">已连接</Tag>}
            <Typography.Text type="secondary" className="header-api">
              API {apiBase}
            </Typography.Text>
          </Space>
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
    </Layout>
  )
}
