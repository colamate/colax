/**
 * @name conversation-marks.test.ts
 * @description 自动化测试：会话节点 marks 数据
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { AssistantTurn, ConversationItem } from '@/widgets/lib/chat-turns'
import {
  buildConversationMarks,
  CONVERSATION_MARKS_THRESHOLD,
} from '@/pages/sessions/lib/conversation-marks'

function turn(id: number, prompt: string, reply: string): ConversationItem {
  const user = { id, role: 'user' as const, text: prompt, createdAt: '2026-12-16T09:00:00.000Z' }
  const assistant = {
    id: id + 100,
    role: 'assistant' as const,
    text: reply,
    createdAt: '2026-12-16T09:00:05.000Z',
  }
  const item: AssistantTurn = {
    key: `turn-${id}`,
    user,
    parts: [{ kind: 'reply', message: assistant }],
    stopped: null,
    error: null,
    startedAt: user.createdAt,
    endedAt: assistant.createdAt,
    durationMs: 5000,
    completed: true,
    toolCount: 0,
    stepCount: 1,
    lastReplyId: assistant.id,
  }
  return { kind: 'turn', turn: item }
}

describe('会话节点 marks 数据', () => {
  it('只有超过 3 轮才返回节点', () => {
    expect(CONVERSATION_MARKS_THRESHOLD).toBe(3)
    expect(
      buildConversationMarks([turn(1, '一', '甲'), turn(2, '二', '乙'), turn(3, '三', '丙')]),
    ).toEqual([])
    const marks = buildConversationMarks([
      turn(1, '一', '甲'),
      turn(2, '二', '乙'),
      turn(3, '三', '丙'),
      turn(4, '四', '丁'),
    ])
    expect(marks).toHaveLength(4)
    expect(marks[0]).toEqual({ key: 'turn-1', title: '一', summary: '甲' })
  })

  it('摘要压缩空白并保留正文', () => {
    const marks = buildConversationMarks([
      turn(1, '第一轮\n标题', '第一段\n\n第二段'),
      turn(2, '二', '乙'),
      turn(3, '三', '丙'),
      turn(4, '四', '丁'),
    ])
    expect(marks[0]?.title).toBe('第一轮 标题')
    expect(marks[0]?.summary).toBe('第一段 第二段')
  })

  it('忽略无用户轮次与 notice 条目，并为空结果提供回退摘要', () => {
    const base = turn(1, '一', '')
    if (base.kind !== 'turn') throw new Error('expected turn')
    const pending: ConversationItem = {
      kind: 'turn',
      turn: { ...base.turn, completed: false, durationMs: null },
    }
    const withNotice: ConversationItem = {
      kind: 'notice',
      message: {
        id: 900,
        role: 'stopped',
        text: '已停止生成',
        createdAt: '2026-12-16T09:00:00.000Z',
      },
    }
    const noUser: ConversationItem = {
      kind: 'turn',
      turn: { ...base.turn, key: 'turn-system', user: null },
    }
    const marks = buildConversationMarks([
      pending,
      withNotice,
      noUser,
      turn(2, '二', '乙'),
      turn(3, '三', '丙'),
      turn(4, '四', '丁'),
    ])
    expect(marks).toHaveLength(4)
    expect(marks[0]?.summary).toBe('正在生成回复…')
    expect(marks.map((mark) => mark.key)).toEqual(['turn-1', 'turn-2', 'turn-3', 'turn-4'])
  })
})
