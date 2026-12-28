/**
 * @name permissions.tsx
 * @description 权限管理页（Ant Design Tabs）：角色与权限、管理员账号、审计日志。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { Tabs } from 'antd'
import type { TabsProps } from 'antd'
import type { ReactElement } from 'react'

import { PERMISSIONS_TABS, type PermissionsTab } from '@common/config/routes'
import { PERMISSIONS_ICONS } from '@widget/module/nav-icons/navIcons'
import { Audit } from '@pages/audit/audit'
import { ManagersPanel } from '@pages/permissions/components/ManagersPanel'
import { RolesPanel } from '@pages/permissions/components/RolesPanel'
import styles from '@pages/permissions/permissions.module.css'

/**
 * 权限管理页：角色与权限、管理员账号、审计日志三个页签。
 *
 * @param props.token 管理端 access token
 * @param props.tab 当前页签（来自 URL ?tab=）
 * @param props.onTabChange 页签切换回调（写入 URL）
 * @returns 权限管理页
 */
export function Permissions(props: {
  token: string
  tab: PermissionsTab
  onTabChange: (tab: PermissionsTab) => void
}): ReactElement {
  const items: TabsProps['items'] = PERMISSIONS_TABS.map((tab) => ({
    key: tab.value,
    label: (
      <span className={styles.tabLabel}>
        {PERMISSIONS_ICONS[tab.value]}
        {tab.label}
      </span>
    ),
    children:
      tab.value === 'roles' ? (
        <RolesPanel token={props.token} />
      ) : tab.value === 'managers' ? (
        <ManagersPanel token={props.token} />
      ) : (
        <Audit token={props.token} />
      ),
  }))

  return (
    <div className={styles.page} data-table-page>
      <Tabs
        className={styles.tabs}
        tabBarStyle={{ marginBottom: 'var(--sp-5)' }}
        activeKey={props.tab}
        onChange={(key) => props.onTabChange(key as PermissionsTab)}
        items={items}
      />
    </div>
  )
}
