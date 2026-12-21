/**
 * @name session-groups.ts
 * @description 分组所需的最小会话字段。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { SessionArchiveFilter, SessionView } from '../../common/config/preferences'

/** 分组所需的最小会话字段。 */
export interface GroupableSession {
  readonly id: string
  readonly title: string
  readonly projectId: string | null
  readonly updatedAt: string
  /** 置顶标记：置顶会话优先于按时间排序的普通会话。 */
  readonly pinned?: boolean
  /** 归档状态缺省时按进行中处理，保证旧调用方无需改动。 */
  readonly status?: 'active' | 'archived'
  /** 会话绑定的供应商类型；缺省表示跟随默认。 */
  readonly providerKind?: string | null
  /** 会话绑定的模型；缺省表示跟随供应商默认。 */
  readonly model?: string | null
  /** 运行时状态；缺省按空闲处理。 */
  readonly runtimeState?: 'idle' | 'running' | 'error'
  /** 最近一次失败原因。 */
  readonly lastError?: string | null
}

/** 分组所需的最小项目字段。 */
export interface GroupableProject {
  readonly id: string
  readonly name: string
  readonly path: string
}

/** 侧边栏中的一个会话分组。 */
export interface SessionGroup<T extends GroupableSession = GroupableSession> {
  readonly key: string
  readonly label: string
  readonly path: string | null
  readonly projectId: string | null
  readonly sessions: T[]
}

function newestFirst<T extends GroupableSession>(sessions: readonly T[]): T[] {
  return [...sessions].sort((left, right) => {
    const pinnedDelta = Number(right.pinned === true) - Number(left.pinned === true)
    if (pinnedDelta !== 0) return pinnedDelta
    return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
  })
}

function latest(group: SessionGroup): number {
  return group.sessions[0] === undefined ? 0 : new Date(group.sessions[0].updatedAt).getTime()
}

function hasPinned(group: SessionGroup): boolean {
  return group.sessions.some((session) => session.pinned === true)
}

/**
 * 工作区过滤：先按归档筛选，再按标题/项目名模糊匹配。
 * 归档缺省按进行中处理；空查询返回全部归档筛选结果。
 *
 * @param sessions 待过滤的会话（不改变原数组）
 * @param projects 项目列表，用于按项目名匹配
 * @param query 搜索关键字，前后空格会被忽略
 * @param archive 归档筛选：all 显示全部，active 隐藏已归档，archived 仅显示已归档
 * @returns 过滤后的会话，原顺序保持不变
 */
export function filterSessions<T extends GroupableSession>(
  sessions: readonly T[],
  projects: readonly GroupableProject[],
  query: string,
  archive: SessionArchiveFilter = 'active',
): T[] {
  const term = query.trim().toLowerCase()
  const projectsById = new Map(projects.map((project) => [project.id, project]))
  return sessions.filter((item) => {
    const status = item.status ?? 'active'
    if (archive === 'active' && status !== 'active') {
      return false
    }
    if (archive === 'archived' && status !== 'archived') {
      return false
    }
    if (term === '') {
      return true
    }
    const project = item.projectId === null ? undefined : projectsById.get(item.projectId)
    return (
      item.title.toLowerCase().includes(term) || (project?.name ?? '').toLowerCase().includes(term)
    )
  })
}

/**
 * 平铺视图按更新时间倒序返回一个列表；项目视图按项目聚合。
 * 空项目也会保留，方便新建项目后直接从侧边栏发起对话；
 * 没有有效项目的会话进入“未归项目”分组。
 *
 * @returns 已排序的分组；平铺且无会话时为空数组
 */
export function groupSessions<T extends GroupableSession>(
  sessions: readonly T[],
  projects: readonly GroupableProject[],
  view: SessionView,
): SessionGroup<T>[] {
  const ordered = newestFirst(sessions)
  if (view === 'flat') {
    return ordered.length === 0
      ? []
      : [{ key: 'all', label: '', path: null, projectId: null, sessions: ordered }]
  }

  const projectsById = new Map(projects.map((project) => [project.id, project]))
  const byProject = new Map<string, T[]>()
  const ungrouped: T[] = []
  for (const session of ordered) {
    const project = session.projectId === null ? undefined : projectsById.get(session.projectId)
    if (project === undefined) {
      ungrouped.push(session)
      continue
    }
    const bucket = byProject.get(project.id)
    if (bucket === undefined) {
      byProject.set(project.id, [session])
    } else {
      bucket.push(session)
    }
  }

  // 空项目也保留：新建项目后可以直接从侧边栏的“+”发起对话。
  const groups: SessionGroup<T>[] = projects.map((project) => ({
    key: `project:${project.id}`,
    label: project.name,
    path: project.path,
    projectId: project.id,
    sessions: byProject.get(project.id) ?? [],
  }))
  if (ungrouped.length > 0) {
    groups.push({
      key: 'ungrouped',
      label: '未归项目',
      path: null,
      projectId: null,
      sessions: ungrouped,
    })
  }
  // groups 是上面新建的局部数组，原地排序不会影响调用方数据。
  return groups.sort((left, right) => {
    const pinnedDelta = Number(hasPinned(right)) - Number(hasPinned(left))
    if (pinnedDelta !== 0) return pinnedDelta
    const byTime = latest(right) - latest(left)
    return byTime !== 0 ? byTime : left.label.localeCompare(right.label, 'zh-CN')
  })
}
