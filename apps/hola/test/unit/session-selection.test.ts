/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { resolveLoadedSelectedId } from '@/pages/sessions/lib/session-selection'

describe('会话列表刷新后的选中态', () => {
  it('新建会话草稿态在列表刷新时保持 null，不被首条会话劫持', () => {
    expect(
      resolveLoadedSelectedId({
        current: null,
        sessionIds: ['s1', 's2'],
        remembered: null,
        draftNewChat: true,
        createdSessionId: null,
      }),
    ).toBeNull()
  })

  it('非草稿态优先保留当前，其次恢复上次，再回落首条', () => {
    expect(
      resolveLoadedSelectedId({
        current: 's2',
        sessionIds: ['s1', 's2'],
        remembered: 's1',
        draftNewChat: false,
        createdSessionId: null,
      }),
    ).toBe('s2')
    expect(
      resolveLoadedSelectedId({
        current: null,
        sessionIds: ['s1', 's2'],
        remembered: 's2',
        draftNewChat: false,
        createdSessionId: null,
      }),
    ).toBe('s2')
    expect(
      resolveLoadedSelectedId({
        current: null,
        sessionIds: ['s1', 's2'],
        remembered: 'gone',
        draftNewChat: false,
        createdSessionId: null,
      }),
    ).toBe('s1')
    expect(
      resolveLoadedSelectedId({
        current: null,
        sessionIds: [],
        remembered: null,
        draftNewChat: false,
        createdSessionId: null,
      }),
    ).toBeNull()
  })

  it('新建会话落库后即使暂未进入列表也保留其选中态', () => {
    expect(
      resolveLoadedSelectedId({
        current: 'new-id',
        sessionIds: ['s1'],
        remembered: null,
        draftNewChat: false,
        createdSessionId: 'new-id',
      }),
    ).toBe('new-id')
  })
})
