/**
 * @name running-status.test.ts
 * @description 自动化测试：运行中尾部状态
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { AssistantTurn, ConversationItem } from '@/widgets/lib/chat-turns'
import { runningLabel, runningSeconds } from '@/pages/sessions/lib/running-status'

function turn(startedAt: string, withUser = true): ConversationItem {
  const item: AssistantTurn = {
    key: 'turn-1',
    user: withUser ? { id: 1, role: 'user', text: '你好', createdAt: startedAt } : null,
    parts: [],
    stopped: null,
    error: null,
    startedAt,
    endedAt: startedAt,
    durationMs: null,
    completed: false,
    toolCount: 0,
    stepCount: 0,
    lastReplyId: null,
  }
  return { kind: 'turn', turn: item }
}

function seconds(conversation: readonly ConversationItem[], now: number): number | null {
  return runningSeconds(conversation, now)
}

describe('运行中尾部状态', () => {
  it('从最后一条用户消息开始计时', () => {
    const conversation = [turn('2026-12-15T09:00:00.000Z')]
    expect(seconds(conversation, Date.parse('2026-12-15T09:00:16.000Z'))).toBe(16)
  })

  it('没有用户消息或时间无效时退回通用文案', () => {
    expect(seconds([turn('2026-12-15T09:00:00.000Z', false)], Date.now())).toBeNull()
    expect(seconds([turn('not-a-date')], Date.now())).toBeNull()
    expect(seconds([], Date.now())).toBeNull()
  })

  it('只输出一种稳定措辞', () => {
    const conversation = [turn('2026-12-15T09:00:00.000Z')]
    expect(runningLabel(conversation, Date.parse('2026-12-15T09:00:00.000Z'))).toBe(
      '正在处理 · 0 秒',
    )
    expect(runningLabel(conversation, Date.parse('2026-12-15T09:00:08.000Z'))).toBe(
      '正在处理 · 8 秒',
    )
    expect(runningLabel([], Date.now())).toBe('正在处理')
  })
})
