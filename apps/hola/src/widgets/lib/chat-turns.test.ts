/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import type { ChatMessage } from '../api/interface/sessions'
import { groupConversation, turnText } from './chat-turns'

function message(
  id: number,
  role: ChatMessage['role'],
  text: string,
  tool?: ChatMessage['tool'],
): ChatMessage {
  return {
    id,
    role,
    text,
    createdAt: `2026-12-04T10:00:${String(id).padStart(2, '0')}.000Z`,
    ...(tool === undefined ? {} : { tool }),
  }
}

describe('groupConversation', () => {
  it('把思考、工具与结论合并为一轮助手回复', () => {
    const items = groupConversation([
      message(1, 'user', '看看目录'),
      message(2, 'reasoning', '先列目录'),
      message(3, 'tool', 'bash', {
        callId: 'c1',
        name: 'bash',
        arguments: '{}',
        output: 'a.txt',
        status: 'done',
      }),
      message(4, 'assistant', '目录里有 **a.txt**'),
      message(5, 'user', '再看看'),
    ])

    expect(items.map((item) => item.kind)).toEqual(['user', 'assistant', 'user'])
    const turn = items[1]
    if (turn?.kind !== 'assistant') {
      throw new Error('第二项应为合并后的助手轮次')
    }
    expect(turn.turn.reasoning.map((item) => item.text)).toEqual(['先列目录'])
    expect(turn.turn.tools.map((item) => item.tool?.name)).toEqual(['bash'])
    expect(turnText(turn.turn)).toBe('目录里有 **a.txt**')
  })

  it('停止标记挂到当前轮次而不是独立气泡', () => {
    const items = groupConversation([
      message(1, 'user', '停下'),
      message(2, 'assistant', '好'),
      message(3, 'stopped', '已停止生成'),
    ])

    expect(items).toHaveLength(2)
    const turn = items[1]
    if (turn?.kind !== 'assistant') {
      throw new Error('停止标记应挂到当前轮次')
    }
    expect(turn.turn.stopped?.text).toBe('已停止生成')
  })
})
