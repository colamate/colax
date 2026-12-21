/**
 * @name message-model.test.ts
 * @description 自动化测试：助手消息模型来源
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { settleMessage } from '@/pages/sessions/lib/chat-stream'
import { buildConversation } from '@/widgets/lib/chat-turns'
import type { ChatMessage } from '@/widgets/api/interface/sessions'

const HERE = dirname(fileURLToPath(import.meta.url))
const turnView = readFileSync(
  join(HERE, '../../src/pages/sessions/components/TurnView.tsx'),
  'utf8',
)

function message(overrides: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'role' | 'text'>) {
  return {
    createdAt: '2026-12-16T03:00:00.000Z',
    ...overrides,
  } satisfies ChatMessage
}

describe('助手消息模型来源', () => {
  it('流式回复收口时写入实际模型', () => {
    const draft = message({ id: -1, role: 'assistant', text: '部分', streaming: true })
    const settled = settleMessage([draft], 'assistant', '完整回复', 'hy4')
    expect(settled[0]).toMatchObject({
      role: 'assistant',
      text: '完整回复',
      streaming: false,
      model: 'hy4',
    })
  })

  it('没有模型帧时保持缺省，不覆盖已有来源', () => {
    const draft = message({
      id: -1,
      role: 'assistant',
      text: '部分',
      streaming: true,
      model: 'hy4',
    })
    expect(settleMessage([draft], 'assistant', '完整回复')[0]?.model).toBe('hy4')
    const plain = settleMessage([], 'assistant', '首次回复')
    expect(plain[0]).not.toHaveProperty('model')
  })

  it('轮次投影保留回复上的模型，供页脚展示', () => {
    const conversation = buildConversation(
      [
        message({ id: 1, role: 'user', text: '你是什么模型' }),
        message({ id: 2, role: 'assistant', text: '我是 hy4', model: 'hy4' }),
      ],
      false,
    )
    const turn = conversation[0]
    expect(turn?.kind).toBe('turn')
    if (turn?.kind !== 'turn') return
    const reply = turn.turn.parts.find((part) => part.kind === 'reply')
    expect(reply?.kind === 'reply' ? reply.message.model : undefined).toBe('hy4')
  })

  it('回复页脚渲染实际模型标签', () => {
    expect(turnView).toContain('data-testid="message-model"')
    expect(turnView).toContain('模型 {replyModel}')
  })
})
