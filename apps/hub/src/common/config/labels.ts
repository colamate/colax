/**
 * @name labels.ts
 * @description Hub 枚举中文标签、状态语气与筛选/分组纯函数，供页面与单测共用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export const KIND_LABELS = {
  agent: 'Agent',
  skill: 'Skill',
  mcp: 'MCP',
  template: '模版',
} as const

export const SURFACE_LABELS = {
  cloud: '云端',
  desktop: '桌面本地',
  both: '云端与桌面',
} as const

export const CATEGORY_LABELS = {
  general: '通用',
  development: '开发',
  office: '办公',
  study: '学习',
  entertainment: '娱乐',
  data: '数据',
  integration: '集成',
} as const

export const ASSET_STATUS_LABELS = {
  draft: '草稿',
  pending_review: '待审核',
  published: '已发布',
  rejected: '已驳回',
  deprecated: '已下架',
} as const

export const REQUIREMENT_STATUS_LABELS = {
  open: '待分诊',
  triaged: '已分诊',
  planned: '已规划',
  in_progress: '开发中',
  released: '已发布',
  declined: '不采纳',
} as const

export const PRIORITY_LABELS = {
  p0: 'P0 紧急',
  p1: 'P1 高',
  p2: 'P2 中',
  p3: 'P3 低',
} as const

export const PLATFORM_LABELS = {
  hola: 'Hola',
  hub: 'Hub',
} as const

export const MODULE_LABELS = {
  hola: 'Hola 产品',
  hub: 'Hub 门户',
  auth: '认证',
  ucenter: '用户中心',
  manager: '管理端',
  website: '官网',
  desktop: '桌面端',
} as const

export const REQUIREMENT_BOARD_LANES = [
  'open',
  'triaged',
  'planned',
  'in_progress',
  'released',
  'declined',
] as const

export const REVIEW_STATUS_OPTIONS = [
  'pending_review',
  'published',
  'rejected',
  'deprecated',
] as const

export type AssetKind = keyof typeof KIND_LABELS
export type AssetSurface = keyof typeof SURFACE_LABELS
export type AssetCategory = keyof typeof CATEGORY_LABELS
export type AssetStatus = keyof typeof ASSET_STATUS_LABELS
export type RequirementStatus = keyof typeof REQUIREMENT_STATUS_LABELS
export type Priority = keyof typeof PRIORITY_LABELS
export type Platform = keyof typeof PLATFORM_LABELS
export type Module = keyof typeof MODULE_LABELS
export type NoticeTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger'

/**
 * 将资产状态映射为提示语气。
 *
 * @param status 资产状态
 * @returns 提示条与徽标使用的语气
 */
export function assetStatusTone(status: string): NoticeTone {
  if (status === 'published') return 'success'
  if (status === 'pending_review') return 'warn'
  if (status === 'rejected' || status === 'deprecated') return 'danger'
  return 'neutral'
}

/**
 * 将需求状态映射为提示语气。
 *
 * @param status 需求状态
 * @returns 提示条与徽标使用的语气
 */
export function requirementStatusTone(status: string): NoticeTone {
  if (status === 'released') return 'success'
  if (status === 'declined') return 'danger'
  if (status === 'in_progress' || status === 'planned') return 'accent'
  if (status === 'triaged') return 'warn'
  return 'neutral'
}

/**
 * 规范化中文标签查询，未知枚举值回退为原值或空串。
 *
 * @param table 标签字典
 * @param value 枚举值
 * @returns 中文标签
 */
export function labelOf<T extends string>(
  table: Readonly<Record<string, string>>,
  value: T,
): string {
  return table[value] ?? value
}

export interface AssetFilterState {
  kind: string
  category: string
  surface: string
  sort: string
  q: string
  tag: string
  mine: boolean
  page: number
}

/** 创建目录默认筛选条件。 */
export function defaultAssetFilters(): AssetFilterState {
  return {
    kind: '',
    category: '',
    surface: '',
    sort: 'updated',
    q: '',
    tag: '',
    mine: false,
    page: 1,
  }
}

/**
 * 将筛选状态转换为 `/hub/assets` 查询参数，剔除空值避免后端枚举校验失败。
 *
 * @param filters 筛选状态
 * @returns 可直接序列化为 URLSearchParams 的键值对象
 */
export function buildAssetQuery(filters: AssetFilterState): Record<string, string> {
  const query: Record<string, string> = { sort: filters.sort, page: String(filters.page) }
  if (filters.kind !== '') query.kind = filters.kind
  if (filters.category !== '') query.category = filters.category
  if (filters.surface !== '') query.surface = filters.surface
  if (filters.tag.trim() !== '') query.tag = filters.tag.trim()
  if (filters.q.trim() !== '') query.q = filters.q.trim()
  if (filters.mine) query.mine = '1'
  return query
}

export interface RequirementFilterState {
  platform: string
  status: string
  priority: string
  module: string
  q: string
  page: number
}

/** 创建需求默认筛选条件。 */
export function defaultRequirementFilters(): RequirementFilterState {
  return { platform: '', status: '', priority: '', module: '', q: '', page: 1 }
}

/**
 * 将需求筛选状态转换为 `/hub/requirements` 查询参数。
 *
 * @param filters 筛选状态
 * @returns 可直接序列化为 URLSearchParams 的键值对象
 */
export function buildRequirementQuery(filters: RequirementFilterState): Record<string, string> {
  const query: Record<string, string> = { page: String(filters.page) }
  if (filters.platform !== '') query.platform = filters.platform
  if (filters.status !== '') query.status = filters.status
  if (filters.priority !== '') query.priority = filters.priority
  if (filters.module !== '') query.module = filters.module
  if (filters.q.trim() !== '') query.q = filters.q.trim()
  return query
}

/**
 * 按状态泳道分组需求，用于看板视图；空泳道保留以便展示拖放目标。
 *
 * @param items 需求列表
 * @returns 按 REQUIREMENT_BOARD_LANES 顺序分组的映射
 */
export function groupRequirementsByStatus<T extends { status: string }>(
  items: readonly T[],
): Record<RequirementStatus, T[]> {
  const lanes = {} as Record<RequirementStatus, T[]>
  for (const status of REQUIREMENT_BOARD_LANES) lanes[status] = []
  for (const item of items) {
    const status = item.status as RequirementStatus
    if (lanes[status] !== undefined) lanes[status].push(item)
  }
  return lanes
}

/**
 * 判断资产 manifest 是否为云端不可安装的 stdio MCP。
 *
 * @param surface 资产适用端
 * @param manifest 已脱敏 manifest
 * @returns 云端可安装时返回 true
 */
export function isInstallableOnCloud(surface: string, manifest?: Record<string, unknown>): boolean {
  if (surface === 'desktop') return false
  if (
    manifest?.transport === 'stdio' ||
    (manifest?.command !== undefined && manifest?.url === undefined)
  ) {
    return false
  }
  return true
}

/** 格式化安装量与投票数，避免界面出现超长数字。 */
export function formatCount(value: number | undefined): string {
  const count = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return count >= 10000 ? `${(count / 10000).toFixed(1)}万` : String(count)
}

/** 格式化 ISO 时间为中文短日期；非法值返回短横线。 */
export function formatDateTime(iso: string | null | undefined): string {
  if (iso === null || iso === undefined || iso === '') return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
