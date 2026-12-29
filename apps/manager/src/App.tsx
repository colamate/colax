/**
 * @name App.tsx
 * @description Alpha Admin 入口：Ant Design ConfigProvider/App/Layout/Menu 外壳与路由内容。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { CloseOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, App as AntdApp, Button, ConfigProvider, Layout, Menu, Modal } from 'antd'
import type { MenuProps } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useEffect, useState, type ReactElement } from 'react'

import { api } from '@widget/api/api'
import { apiBase } from '@common/config/api'
import type { AuthTokens, MeResponse } from '@widget/api/interface/auth'
import { Brand } from '@widget/module/brand/brand'
import {
  HOLA_GROUP_ICONS,
  HOLA_LEAF_ICONS,
  PERMISSIONS_ICONS,
  PRIMARY_NAV_ICONS,
} from '@widget/module/nav-icons/navIcons'

import { ManagerSidebar } from '@widget/module/sidebar/managerSidebar'
import { SettingsPanel } from '@widget/module/settingsPanel/settingsPanel'
import { overlayDrawerConfig, overlayModalConfig } from '@widget/module/overlay/overlayConfig'
import { describe } from '@widget/lib/describe-error'
import { useIsMobile } from '@widget/lib/use-media-query'
import styles from '@/App.module.css'
import { SESSION_KEY } from '@common/config/session'
import {
  DEFAULT_HOLA_PAGE,
  HOLA_MENU,
  PRIMARY_NAV,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  parseSidebarCollapsed,
  primaryPageMeta,
} from '@common/config/navigation'
import {
  canonicalRedirect,
  holaPageHref,
  matchManagerRoute,
  PERMISSIONS_TABS,
  parsePermissionsTab,
  permissionsHref,
  ROUTE_PATHS,
  type PermissionsTab,
} from '@common/config/routes'
import { navigate, useManagerLocation } from '@common/config/router'
import { buildAntdTheme } from '@common/config/antd-theme'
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
  loadTheme,
  saveTheme,
  type ThemeSettings,
} from '@common/config/themes'

const { Header, Content } = Layout

interface StoredSession {
  tokens: AuthTokens
}

function readSession(): StoredSession | null {
  const raw = localStorage.getItem(SESSION_KEY)
  if (raw === null) return null
  try {
    const parsed = JSON.parse(raw) as StoredSession
    return typeof parsed?.tokens?.accessToken === 'string' ? parsed : null
  } catch {
    return null
  }
}

/** 监听系统 reduced-motion 偏好，用于关闭 Antd 动效与自定义位移。 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const listener = (event: MediaQueryListEvent): void => setReduced(event.matches)
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }, [])
  return reduced
}

/** Alpha Admin 入口：主题、登录态与一级/二级/三级菜单骨架。 */
export function App(): ReactElement {
  const [settings, setSettings] = useState<ThemeSettings>(() => loadTheme())
  const reducedMotion = usePrefersReducedMotion()
  const themeConfig = buildAntdTheme(settings, { reducedMotion })

  useEffect(() => {
    saveTheme(settings)
    applyDocumentTheme(settings)
  }, [settings])

  return (
    <ConfigProvider
      locale={zhCN}
      theme={themeConfig}
      button={{ autoInsertSpace: false }}
      modal={overlayModalConfig}
      drawer={overlayDrawerConfig}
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
}): ReactElement {
  const { message: messageApi } = AntdApp.useApp()
  const isMobile = useIsMobile()
  const location = useManagerLocation()
  const route = matchManagerRoute(location.pathname) ?? {
    primary: 'home' as const,
    holaPage: DEFAULT_HOLA_PAGE,
  }
  const primary = route.primary
  const holaPage = route.holaPage
  const meta = primaryPageMeta(primary, holaPage)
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
    document.title = session === null ? '管理员登录 · Alpha Admin' : `${meta.title} · Alpha Admin`
  }, [meta.title, session])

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
        messageApi.warning('登录状态已失效，请重新登录')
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
      messageApi.success(`欢迎回来，${result.manager.displayName}`)
      void loadMe(result.tokens)
    } catch (caught) {
      setError(describe(caught))
      setLoading(false)
    }
  }

  const handleLogout = async (): Promise<void> => {
    const refreshToken = session?.tokens.refreshToken
    setSettingsOpen(false)
    setConfirmLogout(false)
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

  const pageIcon = primary === 'hola' ? HOLA_LEAF_ICONS[holaPage] : PRIMARY_NAV_ICONS[primary]
  const accountName = me?.manager.displayName ?? '—'
  const accountEmail = me?.manager.email ?? ''
  const token = session.tokens.accessToken
  // 仅页面级路由变化时重放入场淡入，页签/筛选等页内更新保持原位。
  const viewKey = primary === 'hola' ? `hola:${holaPage}` : primary

  const settingsPanel = (
    <SettingsPanel
      open={settingsOpen}
      settings={props.settings}
      accountName={accountName}
      accountEmail={accountEmail}
      apiBase={apiBase}
      onClose={() => setSettingsOpen(false)}
      onChange={props.onThemeChange}
      onReset={() => {
        props.onThemeChange(DEFAULT_THEME)
        messageApi.success('已恢复默认外观')
      }}
      onSignOut={() => {
        setSettingsOpen(false)
        setConfirmLogout(true)
      }}
      mobile={isMobile}
    />
  )

  const primaryItems: MenuProps['items'] = PRIMARY_NAV.map((item) => ({
    key: item.key,
    icon: PRIMARY_NAV_ICONS[item.key],
    label: <span data-testid={`primary-nav-${item.key}`}>{item.label}</span>,
  }))

  const goPrimary = (key: string): void => {
    setSettingsOpen(false)
    if (key === 'home') navigate(ROUTE_PATHS.home)
    else if (key === 'permissions') navigate(permissionsHref('roles'))
    else navigate(holaPageHref(DEFAULT_HOLA_PAGE))
  }

  const primaryMenu = (
    <Menu
      mode="horizontal"
      className={styles.primaryMenu}
      selectedKeys={[primary]}
      items={primaryItems}
      onClick={({ key }) => goPrimary(key)}
      style={{
        borderBottom: 0,
        flex: 1,
        minWidth: 0,
        lineHeight: 'var(--topbar-h)',
        fontSize: 'calc(var(--ant-font-size) + 2px)',
      }}
    />
  )

  const mobileHolaItems: MenuProps['items'] = HOLA_MENU.map((group) => ({
    key: `mobile-${group.key}`,
    icon: HOLA_GROUP_ICONS[group.key],
    label: group.label,
    children: group.children.map((leaf) => ({
      key: leaf.key,
      icon: HOLA_LEAF_ICONS[leaf.key],
      label: leaf.label,
    })),
  }))

  const content = (
    <>
      {error !== null && (
        <Alert
          className={styles.banner}
          type="error"
          showIcon
          title={error}
          closable={{ onClose: () => setError(null) }}
        />
      )}
      {primary === 'home' && <Profile me={me} loading={loading} />}
      {primary === 'permissions' && <Permissions token={token} tab={permissionsTab} />}
      {primary === 'hola' && holaPage === 'session-dashboard' && <SessionDashboard token={token} />}
      {primary === 'hola' && holaPage === 'session-logs' && <SessionLogs token={token} />}
      {primary === 'hola' && holaPage === 'operator-dashboard' && (
        <OperatorDashboard token={token} />
      )}
      {primary === 'hola' && holaPage === 'operators' && <OperatorsPanel token={token} />}
      {primary === 'hola' && holaPage === 'user-query' && <UsersPage token={token} />}
    </>
  )

  const statusBadge = (
    <span className={styles.connection} data-testid="connection-state">
      <span
        className={booting ? styles.dotBooting : styles.dotReady}
        data-motion-essential={booting ? '' : undefined}
      />
      {booting ? '加载中' : '已连接'}
    </span>
  )

  const logoutModal = (
    <Modal
      open={confirmLogout}
      title="退出当前账号？"
      okText="退出登录"
      cancelText="取消"
      okButtonProps={{ danger: true, icon: <LogoutOutlined aria-hidden="true" /> }}
      cancelButtonProps={{ icon: <CloseOutlined aria-hidden="true" /> }}
      onOk={() => void handleLogout()}
      onCancel={() => setConfirmLogout(false)}
    >
      退出后需要重新登录才能继续使用 Alpha Admin。
    </Modal>
  )

  const skipLink = (
    <a className={styles.skipLink} href="#manager-main-content">
      跳到主要内容
    </a>
  )

  if (isMobile) {
    return (
      <>
        {skipLink}
        <Layout className={styles.mobileShell}>
          <Header className={styles.mobileTop}>
            <Brand compact />
            <div className={styles.mobilePrimary}>{primaryMenu}</div>
            <Button
              type="text"
              icon={<UserOutlined aria-hidden="true" />}
              aria-label="账户与设置"
              data-testid="account-menu"
              onClick={() => setSettingsOpen(true)}
            />
          </Header>

          {primary === 'hola' && (
            <div className={styles.mobileSubNav}>
              <Menu
                mode="horizontal"
                selectedKeys={[holaPage]}
                items={mobileHolaItems}
                onClick={({ key }) => {
                  const page = HOLA_MENU.flatMap((group) => group.children).find(
                    (leaf) => leaf.key === key,
                  )
                  if (page !== undefined) navigate(holaPageHref(page.key))
                }}
                style={{
                  borderBottom: 0,
                  lineHeight: 'var(--topbar-h)',
                  fontSize: 'calc(var(--ant-font-size) + 2px)',
                }}
              />
            </div>
          )}
          {primary === 'permissions' && (
            <div className={styles.mobileSubNav}>
              <Menu
                mode="horizontal"
                selectedKeys={[permissionsTab]}
                items={PERMISSIONS_TABS.map((tab) => ({
                  key: tab.value,
                  icon: PERMISSIONS_ICONS[tab.value],
                  label: tab.label,
                }))}
                onClick={({ key }) => navigate(permissionsHref(key as PermissionsTab))}
                style={{
                  borderBottom: 0,
                  lineHeight: 'var(--topbar-h)',
                  fontSize: 'calc(var(--ant-font-size) + 2px)',
                }}
              />
            </div>
          )}
          <Content className={styles.mobileBody} id="manager-main-content" tabIndex={-1}>
            <div className={styles.content}>
              <div key={viewKey} className={styles.pageView} data-testid="page-view">
                <div className={styles.pageHead}>
                  <div className={styles.pageTitleRow}>
                    <span className={styles.pageTitleIcon} aria-hidden="true">
                      {pageIcon}
                    </span>
                    <h1 className={styles.pageTitle}>{meta.title}</h1>
                  </div>
                  <p className={styles.pageSubtitle}>{meta.subtitle}</p>
                </div>
                {content}
              </div>
            </div>
          </Content>
          {settingsPanel}
          {logoutModal}
        </Layout>
      </>
    )
  }

  return (
    <>
      {skipLink}
      <Layout className={styles.shell}>
        <ManagerSidebar
          primary={primary}
          holaPage={holaPage}
          permissionsTab={permissionsTab}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
          accountName={accountName}
          accountEmail={accountEmail}
          avatarUrl={me?.manager.avatarUrl ?? null}
          onOpenAccount={() => setSettingsOpen(true)}
        />
        <Layout className={styles.right}>
          <Header className={styles.topbar}>
            {primaryMenu}
            <div className={styles.topbarRight}>{statusBadge}</div>
          </Header>
          <Content className={styles.main} id="manager-main-content" tabIndex={-1}>
            <div className={styles.content}>
              <div key={viewKey} className={styles.pageView} data-testid="page-view">
                <div className={styles.pageHead}>
                  <div className={styles.pageTitleRow}>
                    <span className={styles.pageTitleIcon} aria-hidden="true">
                      {pageIcon}
                    </span>
                    <h1 className={styles.pageTitle}>{meta.title}</h1>
                  </div>
                  <p className={styles.pageSubtitle}>{meta.subtitle}</p>
                </div>
                {content}
              </div>
            </div>
          </Content>
        </Layout>
        {settingsPanel}
        {logoutModal}
      </Layout>
    </>
  )
}
