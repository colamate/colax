/**
 * @name permissions.tsx
 * @description 权限管理页：按侧栏/移动端二级导航渲染角色与权限、管理员账号或审计日志面板。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import type { PermissionsTab } from '@common/config/routes'
import { Audit } from '@pages/audit/audit'
import { ManagersPanel } from '@pages/permissions/components/ManagersPanel'
import { RolesPanel } from '@pages/permissions/components/RolesPanel'

/**
 * 权限管理页：只渲染当前菜单对应的面板，避免侧栏三级菜单与页内页签重复。
 *
 * @param props.token 管理端 access token
 * @param props.tab 当前分区（来自 URL ?tab=）
 * @returns 当前权限管理面板
 */
export function Permissions(props: { token: string; tab: PermissionsTab }): ReactElement {
  if (props.tab === 'managers') return <ManagersPanel token={props.token} />
  if (props.tab === 'audit') return <Audit token={props.token} />
  return <RolesPanel token={props.token} />
}
