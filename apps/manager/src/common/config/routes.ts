/**
 * @name routes.ts
 * @description Alpha Admin 路由路径与查询串默认值的唯一事实源。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { DEFAULT_HOLA_PAGE, type HolaPage, type PrimaryKey } from '@common/config/navigation'

export type PermissionsTab = 'roles' | 'managers' | 'audit'

export const ROUTE_PATHS = {
  home: '/home',
  permissions: '/permissions',
  sessionDashboard: '/hola/sessions/dashboard',
  sessionLogs: '/hola/sessions/logs',
  operatorDashboard: '/hola/operators/dashboard',
  operators: '/hola/operators',
  users: '/hola/users',
} as const

export const HOLA_PAGE_PATH: Record<HolaPage, string> = {
  'session-dashboard': ROUTE_PATHS.sessionDashboard,
  'session-logs': ROUTE_PATHS.sessionLogs,
  'operator-dashboard': ROUTE_PATHS.operatorDashboard,
  operators: ROUTE_PATHS.operators,
  'user-query': ROUTE_PATHS.users,
}

/** 每个 Hola 页面默认查询参数，保证点击菜单后 URL 明确可读、可刷新恢复。 */
export const HOLA_PAGE_DEFAULT_QUERY: Record<HolaPage, string> = {
  'session-dashboard': 'granularity=day',
  'session-logs': 'searchField=all',
  'operator-dashboard': 'granularity=day',
  operators: 'status=all',
  'user-query': 'status=all',
}

export const PERMISSIONS_TABS: ReadonlyArray<{ value: PermissionsTab; label: string }> = [
  { value: 'roles', label: '角色与权限' },
  { value: 'managers', label: '管理员账号' },
  { value: 'audit', label: '审计日志' },
]

/** 解析权限管理页签，未知值回退为角色与权限。 */
export function parsePermissionsTab(raw: string | null): PermissionsTab {
  if (raw === 'managers' || raw === 'audit' || raw === 'roles') return raw
  return 'roles'
}

/** 生成 Hola 页面完整 href（含默认查询串）。 */
export function holaPageHref(page: HolaPage): string {
  const query = HOLA_PAGE_DEFAULT_QUERY[page]
  return query === '' ? HOLA_PAGE_PATH[page] : `${HOLA_PAGE_PATH[page]}?${query}`
}

/** 生成权限管理页签完整 href。 */
export function permissionsHref(tab: PermissionsTab): string {
  return `${ROUTE_PATHS.permissions}?tab=${tab}`
}

function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/**
 * 解析当前 pathname 对应的一级/二级页面；未知路径返回 null。
 *
 * @param pathname `window.location.pathname`
 * @returns 路由归属；未匹配返回 null
 */
export function matchManagerRoute(
  pathname: string,
): { primary: PrimaryKey; holaPage: HolaPage } | null {
  const path = normalizePathname(pathname)
  if (path === ROUTE_PATHS.home || path === '/') {
    return { primary: 'home', holaPage: DEFAULT_HOLA_PAGE }
  }
  if (path === ROUTE_PATHS.permissions) {
    return { primary: 'permissions', holaPage: DEFAULT_HOLA_PAGE }
  }
  if (path === '/hola') {
    return { primary: 'hola', holaPage: DEFAULT_HOLA_PAGE }
  }
  const holaEntry = Object.entries(HOLA_PAGE_PATH).find(([, target]) => target === path)
  if (holaEntry !== undefined) {
    return { primary: 'hola', holaPage: holaEntry[0] as HolaPage }
  }
  return null
}

/**
 * 规范化首次进入或未知路径的跳转目标；已匹配路径返回 null。
 *
 * @param pathname 当前 pathname
 * @param search 当前查询串
 * @returns 需要替换的完整 href；无需替换时为 null
 */
export function canonicalRedirect(pathname: string, search: string): string | null {
  const path = normalizePathname(pathname)
  const matched = matchManagerRoute(path)
  if (matched === null || path === '/') return ROUTE_PATHS.home
  if (path === '/hola') return holaPageHref(DEFAULT_HOLA_PAGE)
  if (path === ROUTE_PATHS.permissions) {
    const params = new URLSearchParams(search)
    if (!params.has('tab')) return permissionsHref('roles')
  }
  if (matched.primary === 'hola') {
    const params = new URLSearchParams(search)
    const defaults = new URLSearchParams(HOLA_PAGE_DEFAULT_QUERY[matched.holaPage])
    let changed = false
    for (const [key, value] of defaults.entries()) {
      if (!params.has(key)) {
        params.set(key, value)
        changed = true
      }
    }
    if (changed) {
      const query = params.toString()
      return `${HOLA_PAGE_PATH[matched.holaPage]}${query === '' ? '' : `?${query}`}`
    }
  }
  return null
}
