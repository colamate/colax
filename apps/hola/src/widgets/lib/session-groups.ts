/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { SessionView } from '../../common/config/preferences'

/** 分组所需的最小会话字段。 */
export interface GroupableSession {
  readonly id: string
  readonly title: string
  readonly projectId: string | null
  readonly updatedAt: string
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
  return [...sessions].sort(
    (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
  )
}

function latest(group: SessionGroup): number {
  return group.sessions[0] === undefined ? 0 : new Date(group.sessions[0].updatedAt).getTime()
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
    const byTime = latest(right) - latest(left)
    return byTime !== 0 ? byTime : left.label.localeCompare(right.label, 'zh-CN')
  })
}
