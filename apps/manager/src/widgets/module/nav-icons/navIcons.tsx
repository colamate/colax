/**
 * @name navIcons.tsx
 * @description 一级/二级/三级导航图标映射，供桌面侧栏与移动端菜单共用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  AuditOutlined,
  BarChartOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  HomeOutlined,
  IdcardOutlined,
  MessageOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  TeamOutlined,
  UserOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons'
import type { ReactElement } from 'react'

import type { HolaNavGroupKey, HolaPage, PrimaryKey } from '@common/config/navigation'
import type { PermissionsTab } from '@common/config/routes'

export const PRIMARY_NAV_ICONS: Record<PrimaryKey, ReactElement> = {
  home: <HomeOutlined aria-hidden="true" />,
  hola: <MessageOutlined aria-hidden="true" />,
  permissions: <SafetyCertificateOutlined aria-hidden="true" />,
}

export const HOME_NAV_ICON = <IdcardOutlined aria-hidden="true" />

export const HOLA_GROUP_ICONS: Record<HolaNavGroupKey, ReactElement> = {
  sessions: <DatabaseOutlined aria-hidden="true" />,
  operators: <TeamOutlined aria-hidden="true" />,
  users: <UserSwitchOutlined aria-hidden="true" />,
}

export const HOLA_LEAF_ICONS: Record<HolaPage, ReactElement> = {
  'session-dashboard': <BarChartOutlined aria-hidden="true" />,
  'session-logs': <FileTextOutlined aria-hidden="true" />,
  'operator-dashboard': <BarChartOutlined aria-hidden="true" />,
  operators: <ShopOutlined aria-hidden="true" />,
  'user-query': <UserOutlined aria-hidden="true" />,
}

export const PERMISSIONS_ICONS: Record<PermissionsTab, ReactElement> = {
  roles: <SafetyCertificateOutlined aria-hidden="true" />,
  managers: <UserOutlined aria-hidden="true" />,
  audit: <AuditOutlined aria-hidden="true" />,
}

export const PERMISSIONS_ROOT_ICON = <SafetyCertificateOutlined aria-hidden="true" />
