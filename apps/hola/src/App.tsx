import {
  App as AntdApp,
  Avatar,
  Button,
  ConfigProvider,
  Layout,
  Menu,
  Popconfirm,
  Spin,
  Tooltip,
  theme,
} from 'antd'
import zhCN from 'antd/locale/zh_CN'
import {
  AppstoreOutlined,
  CommentOutlined,
  FolderOutlined,
  InboxOutlined,
  LogoutOutlined,
  MoonOutlined,
  ProjectOutlined,
  SunOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { lazy, Suspense, useEffect, useState, type ReactElement } from 'react'

import { Login, type AuthMode, type LoginValues } from './pages/Login/Login'
import { Sessions } from './pages/Sessions/Sessions'

// Secondary pages are split so the session list stays the light first paint.
const Assets = lazy(() => import('./pages/Assets/Assets').then((m) => ({ default: m.Assets })))
const Projects = lazy(() =>
  import('./pages/Projects/Projects').then((m) => ({ default: m.Projects })),
)
const Tasks = lazy(() => import('./pages/Tasks/Tasks').then((m) => ({ default: m.Tasks })))
const Resources = lazy(() =>
  import('./pages/Resources/Resources').then((m) => ({ default: m.Resources })),
)
import { api, readAuth, type AuthState, type MeResponse } from './widgets/apis/client'
import { Brand } from './widgets/components/Brand/Brand'
import { describe } from './widgets/libs/describe-error'
import { DEFAULT_THEME, themeConfigOf, type ThemeSettings } from './widgets/themes/config'

const { Content, Header, Sider } = Layout

type PageKey = 'sessions' | 'assets' | 'projects' | 'tasks' | 'resources'

const NAV_ITEMS = [
  { key: 'sessions', icon: <CommentOutlined />, label: '会话', subtitle: '目录、成员与附件' },
  { key: 'assets', icon: <AppstoreOutlined />, label: '资产', subtitle: 'Skills、MCPs 与 Agents' },
  { key: 'projects', icon: <ProjectOutlined />, label: '项目', subtitle: '工作目录与会话分组' },
  { key: 'tasks', icon: <InboxOutlined />, label: '任务', subtitle: '项目内的工作项' },
  { key: 'resources', icon: <FolderOutlined />, label: '资源', subtitle: '文件、链接与笔记' },
]

export function App(): ReactElement {
  const [settings, setSettings] = useState<ThemeSettings>(DEFAULT_THEME)
  const [auth, setAuth] = useState<AuthState | undefined>(() => readAuth())
  const [account, setAccount] = useState<MeResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [booting, setBooting] = useState(() => readAuth() !== undefined)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.dataset.holaTheme = settings.dark ? 'dark' : 'light'
    document.documentElement.style.colorScheme = settings.dark ? 'dark' : 'light'
  }, [settings.dark])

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
    <ConfigProvider locale={zhCN} theme={themeConfigOf(settings)}>
      <AntdApp>
        {auth === undefined ? (
          <Login
            busy={busy}
            error={error}
            onSubmit={(mode, values) => void submitAuth(mode, values)}
          />
        ) : (
          <Shell
            auth={auth}
            account={account}
            booting={booting}
            settings={settings}
            busy={busy}
            onToggleTheme={() => setSettings((current) => ({ ...current, dark: !current.dark }))}
            onSignOut={() => void signOut()}
          />
        )}
      </AntdApp>
    </ConfigProvider>
  )
}

function Shell(props: {
  auth: AuthState
  account: MeResponse | null
  booting: boolean
  settings: ThemeSettings
  busy: boolean
  onToggleTheme(): void
  onSignOut(): void
}): ReactElement {
  const { token } = theme.useToken()
  const [page, setPage] = useState<PageKey>('sessions')
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const listener = (event: MediaQueryListEvent): void => setMobile(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])

  const current = NAV_ITEMS.find((item) => item.key === page) ?? NAV_ITEMS[0]!
  const accountName = props.account?.user.displayName ?? 'Hola 用户'

  if (mobile) {
    return (
      <div className="mobile-shell">
        <div className="mobile-bar">
          <Brand color={token.colorPrimary} />
          <UserActions
            dark={props.settings.dark}
            busy={props.busy}
            compact
            onToggleTheme={props.onToggleTheme}
            onSignOut={props.onSignOut}
          />
        </div>
        <Menu
          mode="horizontal"
          className="mobile-menu"
          selectedKeys={[page]}
          onClick={({ key }) => setPage(key as PageKey)}
          items={NAV_ITEMS.map(({ key, icon, label }) => ({ key, icon, label }))}
        />
        <div className="mobile-content">
          <PageBody page={page} />
        </div>
      </div>
    )
  }

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <Sider width={232} className="hola-sider">
        <div className="hola-brand">
          <Brand color={token.colorPrimary} />
        </div>
        <Menu
          mode="inline"
          selectedKeys={[page]}
          onClick={({ key }) => setPage(key as PageKey)}
          items={NAV_ITEMS.map(({ key, icon, label }) => ({ key, icon, label }))}
        />
        <div className="hola-footer">
          <div className="hola-user">
            <Avatar size={30} icon={<UserOutlined />} />
            <span className="hola-user-text">
              <span className="hola-user-name">{accountName}</span>
              <span className="hola-user-email">{props.auth.email}</span>
            </span>
          </div>
          <UserActions
            dark={props.settings.dark}
            busy={props.busy}
            onToggleTheme={props.onToggleTheme}
            onSignOut={props.onSignOut}
          />
        </div>
      </Sider>

      <Layout style={{ background: 'transparent' }}>
        <Header className="hola-header">
          <div>
            <h1 className="hola-header-title">{current.label}</h1>
            <div className="hola-header-subtitle">{current.subtitle}</div>
          </div>
          <div className="hola-header-meta">
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 7,
                background: props.booting ? '#ff9f0a' : '#34c759',
                display: 'inline-block',
              }}
            />
            {props.booting ? '加载中' : '已连接'}
          </div>
        </Header>

        <Content className="hola-content">
          <PageBody page={page} />
        </Content>
      </Layout>
    </Layout>
  )
}

function UserActions(props: {
  dark: boolean
  busy: boolean
  compact?: boolean
  onToggleTheme(): void
  onSignOut(): void
}): ReactElement {
  return (
    <div className="hola-footer-actions">
      <Tooltip title={props.dark ? '切换到浅色' : '切换到深色'}>
        <Button
          type="text"
          size="small"
          icon={props.dark ? <SunOutlined /> : <MoonOutlined />}
          aria-label="切换主题"
          onClick={props.onToggleTheme}
        />
      </Tooltip>
      <Popconfirm title="退出登录？" okText="退出" cancelText="取消" onConfirm={props.onSignOut}>
        <Button
          type="text"
          size="small"
          icon={<LogoutOutlined />}
          loading={props.busy}
          aria-label="退出登录"
        >
          {props.compact === true ? undefined : '退出'}
        </Button>
      </Popconfirm>
    </div>
  )
}

function PageBody(props: { page: PageKey }): ReactElement {
  const page = (() => {
    switch (props.page) {
      case 'assets':
        return <Assets />
      case 'projects':
        return <Projects />
      case 'tasks':
        return <Tasks />
      case 'resources':
        return <Resources />
      default:
        return <Sessions />
    }
  })()

  return (
    <Suspense fallback={<Spin style={{ display: 'block', margin: '80px auto' }} />}>
      {page}
    </Suspense>
  )
}
