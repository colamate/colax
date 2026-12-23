/**
 * @name navigation.ts
 * @description Alpha Admin 一级与 Hola 二级/三级菜单的唯一事实源。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type PrimaryKey = 'home' | 'hola' | 'permissions'

export type HolaPage =
  'session-dashboard' | 'session-logs' | 'operator-dashboard' | 'operators' | 'user-query'

export interface HolaNavLeaf {
  key: HolaPage
  label: string
  subtitle: string
}

export interface HolaNavGroup {
  key: 'sessions' | 'operators' | 'users'
  label: string
  children: HolaNavLeaf[]
}

export const PRIMARY_NAV: ReadonlyArray<{ key: PrimaryKey; label: string }> = [
  { key: 'home', label: '首页' },
  { key: 'hola', label: 'Hola' },
  { key: 'permissions', label: '权限管理' },
]

export type HolaNavGroupKey = HolaNavGroup['key']

export const HOLA_NAV_STORAGE_KEY = 'colax.manager.hola-nav.v1'
export const HOLA_GROUP_KEYS: readonly HolaNavGroupKey[] = ['sessions', 'operators', 'users']
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'colax.manager.sidebar.v1'

/** 解析左侧栏折叠偏好；仅显式 true 视为折叠。 */
export function parseSidebarCollapsed(raw: string | null): boolean {
  return raw === 'true' || raw === '1'
}

export const HOLA_MENU: readonly HolaNavGroup[] = [
  {
    key: 'sessions',
    label: '会话管理',
    children: [
      {
        key: 'session-dashboard',
        label: '会话看板',
        subtitle: '当日、按日、按周、按月的会话用户数与会话次数',
      },
      {
        key: 'session-logs',
        label: '会话日志',
        subtitle: '跨用户检索、查看详情与预览对话',
      },
    ],
  },
  {
    key: 'operators',
    label: '运营商管理',
    children: [
      {
        key: 'operator-dashboard',
        label: '运营商看板',
        subtitle: '按时间粒度查看运营商会话用户数与会话次数',
      },
      {
        key: 'operators',
        label: '运营商',
        subtitle: '运营商列表、新增、编辑与删除',
      },
    ],
  },
  {
    key: 'users',
    label: '用户管理',
    children: [
      {
        key: 'user-query',
        label: '用户查询',
        subtitle: '查询用户、查看详情、分配运营商与黑名单管理',
      },
    ],
  },
]

export const DEFAULT_HOLA_PAGE: HolaPage = 'session-dashboard'

/** 根据 Hola 叶子页面读取标题与副标题。 */
export function holaPageMeta(page: HolaPage): { title: string; subtitle: string } {
  for (const group of HOLA_MENU) {
    for (const leaf of group.children) {
      if (leaf.key === page) return { title: leaf.label, subtitle: leaf.subtitle }
    }
  }
  return { title: 'Hola', subtitle: '' }
}

/** 一级菜单的页面标题与副标题。 */
export function primaryPageMeta(
  primary: PrimaryKey,
  holaPage: HolaPage,
): { title: string; subtitle: string } {
  if (primary === 'home') return { title: '首页', subtitle: '账号信息、角色与权限' }
  if (primary === 'permissions')
    return { title: '权限管理', subtitle: '角色、管理员账号与审计日志' }
  return holaPageMeta(holaPage)
}

/**
 * 解析持久化的折叠菜单分组：只保留合法分组键，非法数据回退为空。
 *
 * @param raw localStorage 中读取的原始字符串
 * @returns 已折叠的分组键列表
 */
export function parseCollapsedHolaGroups(raw: string | null): HolaNavGroupKey[] {
  if (raw === null || raw === '') return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is HolaNavGroupKey =>
        typeof item === 'string' && HOLA_GROUP_KEYS.includes(item as HolaNavGroupKey),
    )
  } catch {
    return []
  }
}

/**
 * 切换某个分组的折叠状态，返回新的已折叠列表。
 *
 * @param collapsed 当前已折叠分组
 * @param key 要切换的分组
 * @returns 切换后的已折叠分组
 */
export function toggleCollapsedHolaGroup(
  collapsed: readonly HolaNavGroupKey[],
  key: HolaNavGroupKey,
): HolaNavGroupKey[] {
  if (collapsed.includes(key)) return collapsed.filter((item) => item !== key)
  return [...collapsed, key]
}
