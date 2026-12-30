/**
 * @name entry-ownership.ts
 * @description 入口唯一性清单：为每个业务动作声明唯一宿主界面，避免同一操作散落多处。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 可承载操作入口的界面区域。 */
export type EntrySurface =
  | 'session-row-more'
  | 'session-row-hover'
  | 'session-header'
  | 'personal-menu'
  | 'workspace-menu'
  | 'inspector'
  | 'settings'

/** 动作的入口归属声明；`removedFrom` 记录本次收敛中已移除的重复入口，便于回归核对。 */
export interface EntryOwnership {
  readonly action: string
  readonly label: string
  readonly owner: EntrySurface
  readonly removedFrom: readonly EntrySurface[]
}

/**
 * 入口归属表：
 * - 会话级管理动作唯一归属会话列表行「更多」；
 * - 当前会话视图/配置动作归属会话顶栏；
 * - 应用级动作（设置、快捷键、退出）归属个人菜单。
 */
export const ENTRY_OWNERSHIP: readonly EntryOwnership[] = [
  { action: 'deleteSession', label: '删除会话', owner: 'session-row-more', removedFrom: ['session-header', 'inspector'] },
  { action: 'archiveSession', label: '归档/恢复会话', owner: 'session-row-more', removedFrom: ['session-header', 'inspector', 'session-row-hover'] },
  { action: 'renameSession', label: '重命名', owner: 'session-row-more', removedFrom: ['session-header'] },
  { action: 'pinSession', label: '置顶/取消置顶', owner: 'session-row-more', removedFrom: [] },
  { action: 'copySessionId', label: '复制会话 ID', owner: 'session-row-more', removedFrom: ['session-header', 'inspector'] },
  { action: 'copySessionLink', label: '复制会话链接', owner: 'session-row-more', removedFrom: ['session-header'] },
  { action: 'forkSession', label: '分叉会话', owner: 'session-row-more', removedFrom: [] },
  { action: 'exportSession', label: '导出会话', owner: 'session-row-more', removedFrom: ['session-header'] },
  { action: 'batchDeleteSessions', label: '批量删除会话', owner: 'workspace-menu', removedFrom: [] },
  { action: 'sessionProperties', label: '会话属性', owner: 'session-header', removedFrom: [] },
  { action: 'workspaceFiles', label: '工作区文件', owner: 'session-header', removedFrom: [] },
  { action: 'sessionConfig', label: '会话配置', owner: 'session-header', removedFrom: ['inspector'] },
  { action: 'appSettings', label: '应用设置', owner: 'personal-menu', removedFrom: ['session-header'] },
  { action: 'shortcutsReference', label: '快捷键', owner: 'personal-menu', removedFrom: ['session-header'] },
  { action: 'signOut', label: '退出登录', owner: 'personal-menu', removedFrom: [] },
]

/**
 * 查询某个界面承载的动作标签列表。
 *
 * @param surface 目标界面
 * @returns 该界面唯一承载的动作标签
 */
export function actionsOwnedBy(surface: EntrySurface): string[] {
  return ENTRY_OWNERSHIP.filter((item) => item.owner === surface).map((item) => item.label)
}

/**
 * 校验入口归属是否唯一且不与已移除的重复入口冲突。
 *
 * @returns 冲突描述列表；为空表示全部唯一
 */
export function findOwnershipConflicts(): string[] {
  const seen = new Set<string>()
  const conflicts: string[] = []
  for (const entry of ENTRY_OWNERSHIP) {
    if (seen.has(entry.action)) conflicts.push(`重复动作：${entry.action}`)
    seen.add(entry.action)
    if (entry.removedFrom.includes(entry.owner)) {
      conflicts.push(`归属与移除列表冲突：${entry.action}`)
    }
  }
  return conflicts
}
