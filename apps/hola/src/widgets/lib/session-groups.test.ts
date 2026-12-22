/**
 * @name session-groups.test.ts
 * @description 自动化测试：groupSessions
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { groupSessions } from '@widget/lib/session-groups'

const projects = [
  { id: 'p1', name: '项目一', path: '/tmp/one' },
  { id: 'p2', name: '项目二', path: '/tmp/two' },
]

const sessions = [
  { id: 's1', title: 'A', projectId: 'p1', updatedAt: '2026-01-01T09:00:00Z' },
  { id: 's2', title: 'B', projectId: null, updatedAt: '2026-01-01T12:00:00Z' },
  { id: 's3', title: 'C', projectId: 'p2', updatedAt: '2026-01-01T10:00:00Z' },
  { id: 's4', title: 'D', projectId: 'p1', updatedAt: '2026-01-01T11:00:00Z' },
  { id: 's5', title: 'E', projectId: 'missing', updatedAt: '2026-01-01T08:00:00Z' },
]

describe('groupSessions', () => {
  it('flattens every session newest first', () => {
    const groups = groupSessions(sessions, projects, 'flat')
    expect(groups).toHaveLength(1)
    expect(groups[0]?.sessions.map((item) => item.id)).toEqual(['s2', 's4', 's3', 's1', 's5'])
  })

  it('groups by project, sorts groups by their newest session, and keeps orphans last', () => {
    const groups = groupSessions(sessions, projects, 'project')
    expect(groups.map((group) => group.key)).toEqual(['ungrouped', 'project:p1', 'project:p2'])
    expect(groups[0]?.label).toBe('未归项目')
    // s2 is the newest ungrouped; s5 belongs here too because its project is gone.
    expect(groups[0]?.sessions.map((item) => item.id)).toEqual(['s2', 's5'])
    expect(groups[1]?.sessions.map((item) => item.id)).toEqual(['s4', 's1'])
    expect(groups[2]?.sessions.map((item) => item.id)).toEqual(['s3'])
  })

  it('keeps empty projects visible so a new chat can start inside them', () => {
    const groups = groupSessions([], projects, 'project')
    expect(groups.map((group) => group.key).sort()).toEqual(['project:p1', 'project:p2'])
    expect(groups.every((group) => group.sessions.length === 0)).toBe(true)
  })

  it('returns no groups for an empty session list in flat mode', () => {
    expect(groupSessions([], projects, 'flat')).toEqual([])
  })
})
