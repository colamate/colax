import {
  App as AntdApp,
  Button,
  ConfigProvider,
  Descriptions,
  Layout,
  Spin,
  Tabs,
  Typography,
  theme,
} from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, useState, type ReactElement } from 'react'

import { Login, type AuthMode, type LoginValues } from './pages/Login/Login'
import { Sessions } from './pages/Sessions/Sessions'
import { api, readAuth, type AuthState, type MeResponse } from './widgets/apis/client'
import { Brand } from './widgets/components/Brand/Brand'
import { describe } from './widgets/libs/describe-error'
import { DEFAULT_THEME, themeConfigOf, type ThemeSettings } from './widgets/themes/config'

const { Content, Header } = Layout

export function App(): ReactElement {
  const [settings, setSettings] = useState<ThemeSettings>(DEFAULT_THEME)
  const [auth, setAuth] = useState<AuthState | undefined>(() => readAuth())
  const [account, setAccount] = useState<MeResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [booting, setBooting] = useState(() => readAuth() !== undefined)
  const [error, setError] = useState<string | null>(null)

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
            dark={settings.dark}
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
  dark: boolean
  onToggleTheme(): void
  onSignOut(): void
}): ReactElement {
  const { token } = theme.useToken()

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
      <Header
        style={{
          alignItems: 'center',
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          display: 'flex',
          gap: 16,
        }}
      >
        <Brand color={token.colorPrimary} />
        <Typography.Text type="secondary">{props.auth.email}</Typography.Text>
        <div style={{ flex: 1 }} />
        <Button onClick={props.onToggleTheme}>{props.dark ? '明亮' : '暗色'}</Button>
        <Button onClick={props.onSignOut}>退出登录</Button>
      </Header>
      <Content style={{ padding: 24 }}>
        {props.booting ? (
          <Spin tip="正在加载账户信息…">
            <div style={{ minHeight: 200 }} />
          </Spin>
        ) : (
          <Tabs
            defaultActiveKey="sessions"
            items={[
              { key: 'sessions', label: '会话', children: <Sessions /> },
              {
                key: 'account',
                label: '账户',
                children: (
                  <Descriptions bordered column={1} size="small" styles={{ label: { width: 160 } }}>
                    <Descriptions.Item label="用户 ID">{props.auth.userId}</Descriptions.Item>
                    <Descriptions.Item label="邮箱">{props.auth.email}</Descriptions.Item>
                    <Descriptions.Item label="显示名称">
                      {props.account?.user.displayName ?? '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="状态">
                      {props.account?.user.status ?? '—'}
                    </Descriptions.Item>
                  </Descriptions>
                ),
              },
            ]}
          />
        )}
      </Content>
    </Layout>
  )
}
