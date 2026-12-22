/**
 * @name session-selection.test.ts
 * @description 自动化测试：会话列表刷新后的选中态
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  resolveLoadedSelectedId,
  shouldResetConversationForSelection,
} from '@pages/sessions/lib/session-selection'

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

  it('重复点击当前会话不重置聊天区，切换会话才重置', () => {
    expect(shouldResetConversationForSelection('s1', 's1')).toBe(false)
    expect(shouldResetConversationForSelection('s1', 's2')).toBe(true)
    expect(shouldResetConversationForSelection(null, 's2')).toBe(true)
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
