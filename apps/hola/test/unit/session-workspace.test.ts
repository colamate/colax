/**
 * @name session-workspace.test.ts
 * @description 自动化测试：工作区分组与归档筛选
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  parseSessionArchiveFilter,
  parseSessionView,
  readSessionArchiveFilter,
  writeSessionArchiveFilter,
} from '@/common/config/preferences'
import { filterSessions, groupSessions } from '@/widgets/lib/session-groups'

const PROJECTS = [
  { id: 'p1', name: 'Colax', path: '/repo/colax' },
  { id: 'p2', name: 'Demo', path: '/repo/demo' },
]

const SESSIONS = [
  {
    id: 's1',
    title: '登录联调',
    projectId: 'p1',
    updatedAt: '2026-12-08T10:00:00.000Z',
    status: 'active' as const,
  },
  {
    id: 's2',
    title: '已归档的需求',
    projectId: 'p1',
    updatedAt: '2026-12-08T09:00:00.000Z',
    status: 'archived' as const,
  },
  {
    id: 's3',
    title: '未归类想法',
    projectId: null,
    updatedAt: '2026-12-08T08:00:00.000Z',
    status: 'active' as const,
  },
  {
    id: 's4',
    title: '旧归档',
    projectId: null,
    updatedAt: '2026-12-08T07:00:00.000Z',
    status: 'archived' as const,
  },
]

function memoryStorage(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem'> {
  const store = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }
}

describe('工作区分组与归档筛选', () => {
  it('默认隐藏已归档：active 只返回进行中会话', () => {
    const result = filterSessions(SESSIONS, PROJECTS, '', 'active')
    expect(result.map((item) => item.id).sort()).toEqual(['s1', 's3'])
  })

  it('全部会话：all 返回含已归档的全部', () => {
    const result = filterSessions(SESSIONS, PROJECTS, '', 'all')
    expect(result).toHaveLength(4)
  })

  it('仅显示已归档：archived 只返回已归档', () => {
    const result = filterSessions(SESSIONS, PROJECTS, '', 'archived')
    expect(result.map((item) => item.id).sort()).toEqual(['s2', 's4'])
  })

  it('搜索同时受归档筛选约束', () => {
    const activeHit = filterSessions(SESSIONS, PROJECTS, '归档', 'active')
    expect(activeHit).toHaveLength(0)
    const allHit = filterSessions(SESSIONS, PROJECTS, '归档', 'all')
    expect(allHit.map((item) => item.id).sort()).toEqual(['s2', 's4'])
  })

  it('按项目名搜索：匹配项目名的会话会被命中', () => {
    const result = filterSessions(SESSIONS, PROJECTS, 'colax', 'all')
    expect(result.map((item) => item.id).sort()).toEqual(['s1', 's2'])
  })

  it('缺省 status 按进行中处理，保证旧数据不丢失', () => {
    const legacy = [
      { id: 'old', title: '旧会话', projectId: null, updatedAt: '2026-12-01T00:00:00.000Z' },
    ]
    expect(filterSessions(legacy, [], '', 'active')).toHaveLength(1)
    expect(filterSessions(legacy, [], '', 'archived')).toHaveLength(0)
  })

  it('分组兼容归档字段：按工作区聚合后已归档仍保留在组内', () => {
    const filtered = filterSessions(SESSIONS, PROJECTS, '', 'all')
    const groups = groupSessions(filtered, PROJECTS, 'project')
    const colax = groups.find((group) => group.key === 'project:p1')
    expect(colax?.sessions.map((item) => item.id).sort()).toEqual(['s1', 's2'])
  })

  it('归档筛选值解析：未知值回退为隐藏已归档', () => {
    expect(parseSessionArchiveFilter(null)).toBe('active')
    expect(parseSessionArchiveFilter('')).toBe('active')
    expect(parseSessionArchiveFilter('unknown')).toBe('active')
    expect(parseSessionArchiveFilter('all')).toBe('all')
    expect(parseSessionArchiveFilter('archived')).toBe('archived')
  })

  it('归档筛选持久化：写入后可读回', () => {
    const storage = memoryStorage()
    expect(readSessionArchiveFilter(storage)).toBe('active')
    writeSessionArchiveFilter('archived', storage)
    expect(readSessionArchiveFilter(storage)).toBe('archived')
    writeSessionArchiveFilter('all', storage)
    expect(readSessionArchiveFilter(storage)).toBe('all')
  })

  it('置顶会话优先：平铺与分组内都把置顶行排在前面，含置顶的分组优先', () => {
    const sessions = [
      {
        id: 'new',
        title: '最新会话',
        projectId: 'p1',
        updatedAt: '2026-12-09T10:00:00.000Z',
        status: 'active' as const,
      },
      {
        id: 'pinned-old',
        title: '旧置顶会话',
        projectId: 'p2',
        updatedAt: '2026-12-01T10:00:00.000Z',
        status: 'active' as const,
        pinned: true,
      },
    ]
    const flat = groupSessions(sessions, PROJECTS, 'flat')
    expect(flat[0]?.sessions.map((item) => item.id)).toEqual(['pinned-old', 'new'])

    const grouped = groupSessions(sessions, PROJECTS, 'project')
    expect(grouped[0]?.key).toBe('project:p2')
    expect(grouped[1]?.key).toBe('project:p1')
    expect(grouped[0]?.sessions.map((item) => item.id)).toEqual(['pinned-old'])
  })

  it('展示方式解析不受本次改动影响', () => {
    expect(parseSessionView('flat')).toBe('flat')
    expect(parseSessionView('project')).toBe('project')
    expect(parseSessionView('unknown')).toBe('project')
  })
})
