/**
 * @name managerSidebar.tsx
 * @description Ant Design 左侧栏：Menu 导航、折叠开关与底部用户信息。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Avatar, Button, Layout, Menu } from 'antd'
import type { MenuProps } from 'antd'
import { useState, type ReactElement } from 'react'

import {
  HOLA_GROUP_KEYS,
  HOLA_NAV_STORAGE_KEY,
  parseCollapsedHolaGroups,
  toggleCollapsedHolaGroup,
  type HolaNavGroupKey,
  type HolaPage,
  type PrimaryKey,
} from '@common/config/navigation'
import { navigate } from '@common/config/router'
import {
  holaPageHref,
  PERMISSIONS_TABS,
  permissionsHref,
  ROUTE_PATHS,
  type PermissionsTab,
} from '@common/config/routes'
import { cx } from '@widget/lib/cx'
import { Brand } from '@widget/module/brand/brand'
import {
  HOLA_GROUP_ICONS,
  HOLA_LEAF_ICONS,
  HOME_NAV_ICON,
  PERMISSIONS_ICONS,
  PERMISSIONS_ROOT_ICON,
} from '@widget/module/nav-icons/navIcons'
import styles from '@widget/module/sidebar/managerSidebar.module.css'

const { Sider } = Layout

function readCollapsed(): HolaNavGroupKey[] {
  try {
    return parseCollapsedHolaGroups(window.localStorage.getItem(HOLA_NAV_STORAGE_KEY))
  } catch {
    return []
  }
}

function persistCollapsed(next: readonly HolaNavGroupKey[]): void {
  try {
    window.localStorage.setItem(HOLA_NAV_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 本地存储不可用时只保留当前会话内折叠状态。
  }
}

/** Ant Design 左侧栏：Menu 导航、折叠开关与底部用户信息。 */
export function ManagerSidebar(props: {
  primary: PrimaryKey
  holaPage: HolaPage
  permissionsTab: PermissionsTab
  collapsed: boolean
  onToggleCollapsed: () => void
  accountName: string
  accountEmail: string
  avatarUrl?: string | null
  onOpenAccount: () => void
}): ReactElement {
  const [collapsedGroups, setCollapsedGroups] = useState<HolaNavGroupKey[]>(readCollapsed)

  const holaItems: MenuProps['items'] = [
    {
      key: 'group-sessions',
      icon: HOLA_GROUP_ICONS.sessions,
      label: <span data-testid="hola-group-toggle-sessions">会话管理</span>,
      children: [
        {
          key: 'session-dashboard',
          icon: HOLA_LEAF_ICONS['session-dashboard'],
          label: <span data-testid="hola-nav-session-dashboard">会话看板</span>,
        },
        {
          key: 'session-logs',
          icon: HOLA_LEAF_ICONS['session-logs'],
          label: <span data-testid="hola-nav-session-logs">会话日志</span>,
        },
      ],
    },
    {
      key: 'group-operators',
      icon: HOLA_GROUP_ICONS.operators,
      label: <span data-testid="hola-group-toggle-operators">运营商管理</span>,
      children: [
        {
          key: 'operator-dashboard',
          icon: HOLA_LEAF_ICONS['operator-dashboard'],
          label: <span data-testid="hola-nav-operator-dashboard">运营商看板</span>,
        },
        {
          key: 'operators',
          icon: HOLA_LEAF_ICONS.operators,
          label: <span data-testid="hola-nav-operators">运营商</span>,
        },
      ],
    },
    {
      key: 'group-users',
      icon: HOLA_GROUP_ICONS.users,
      label: <span data-testid="hola-group-toggle-users">用户管理</span>,
      children: [
        {
          key: 'user-query',
          icon: HOLA_LEAF_ICONS['user-query'],
          label: <span data-testid="hola-nav-user-query">用户查询</span>,
        },
      ],
    },
  ]

  const homeItems: MenuProps['items'] = [
    {
      key: 'home-account',
      icon: HOME_NAV_ICON,
      label: <span data-testid="sidebar-nav-home">账号信息</span>,
    },
  ]

  const permissionItems: MenuProps['items'] = [
    {
      key: 'permissions-root',
      icon: PERMISSIONS_ROOT_ICON,
      label: '权限与审计',
      children: PERMISSIONS_TABS.map((tab) => ({
        key: permissionsHref(tab.value),
        icon: PERMISSIONS_ICONS[tab.value],
        label: <span data-testid={`sidebar-nav-permissions-${tab.value}`}>{tab.label}</span>,
      })),
    },
  ]

  const items =
    props.primary === 'home'
      ? homeItems
      : props.primary === 'permissions'
        ? permissionItems
        : holaItems

  const selectedKeys =
    props.primary === 'home'
      ? ['home-account']
      : props.primary === 'permissions'
        ? [permissionsHref(props.permissionsTab)]
        : [props.holaPage]

  const openKeys =
    props.primary === 'permissions'
      ? ['permissions-root']
      : props.primary === 'hola'
        ? HOLA_GROUP_KEYS.filter((key) => !collapsedGroups.includes(key)).map(
            (key) => `group-${key}`,
          )
        : []

  const onClick: MenuProps['onClick'] = ({ key }) => {
    if (props.primary === 'home') {
      navigate(ROUTE_PATHS.home)
      return
    }
    if (props.primary === 'permissions') {
      navigate(key)
      return
    }
    navigate(holaPageHref(key as HolaPage))
  }

  const onOpenChange = (keys: string[]): void => {
    if (props.primary !== 'hola') return
    let next = collapsedGroups
    for (const groupKey of HOLA_GROUP_KEYS) {
      const isOpen = keys.includes(`group-${groupKey}`)
      const isCollapsed = collapsedGroups.includes(groupKey)
      if (isOpen === isCollapsed) {
        next = toggleCollapsedHolaGroup(next, groupKey)
      }
    }
    persistCollapsed(next)
    setCollapsedGroups(next)
  }

  return (
    <Sider
      className={styles.sider}
      collapsible
      collapsed={props.collapsed}
      collapsedWidth={56}
      trigger={null}
      theme="light"
      width={224}
    >
      <div
        className={styles.inner}
        data-testid="manager-sidebar"
        data-collapsed={props.collapsed ? 'true' : 'false'}
      >
        <div className={cx(styles.brandBar, props.collapsed && styles.brandBarCollapsed)}>
          <Brand compact={props.collapsed} />
          {!props.collapsed && (
            <Button
              type="text"
              size="small"
              icon={<MenuFoldOutlined aria-hidden="true" />}
              aria-label="折叠侧边栏"
              aria-expanded={true}
              data-testid="sidebar-toggle"
              onClick={props.onToggleCollapsed}
            />
          )}
        </div>
        {props.collapsed && (
          <div className={styles.collapsedToggle}>
            <Button
              type="text"
              size="small"
              icon={<MenuUnfoldOutlined aria-hidden="true" />}
              aria-label="展开侧边栏"
              aria-expanded={false}
              data-testid="sidebar-toggle"
              onClick={props.onToggleCollapsed}
            />
          </div>
        )}
        <div className={cx(styles.nav, props.collapsed && styles.navCollapsed)}>
          <Menu
            mode="inline"
            inlineCollapsed={props.collapsed}
            items={items}
            selectedKeys={selectedKeys}
            openKeys={openKeys}
            onOpenChange={onOpenChange}
            onClick={onClick}
            style={{
              borderInlineEnd: 0,
              fontSize: 'calc(var(--ant-font-size) + 2px)',
            }}
          />
        </div>
        <div className={cx(styles.footer, props.collapsed && styles.footerCollapsed)}>
          <Button
            type="text"
            className={cx(styles.accountButton, props.collapsed && styles.accountCollapsed)}
            aria-label="账户与设置"
            data-testid="account-menu"
            onClick={props.onOpenAccount}
          >
            <Avatar
              size={32}
              src={props.avatarUrl ?? undefined}
              icon={<UserOutlined aria-hidden="true" />}
            />
            {!props.collapsed && (
              <span className={styles.accountText}>
                <strong className={styles.accountName}>{props.accountName}</strong>
                <small className={styles.accountEmail}>{props.accountEmail}</small>
              </span>
            )}
            {!props.collapsed && <SettingOutlined aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </Sider>
  )
}
