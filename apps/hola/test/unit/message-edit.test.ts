/**
 * @name message-edit.test.ts
 * @description 自动化测试：消息编辑重发工具
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { ChatMessage } from '@/widgets/api/interface/sessions'
import { canEditMessage, normalizeEditText } from '@/pages/sessions/lib/message-edit'

function message(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 12,
    role: 'user',
    text: '原始消息',
    createdAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  }
}

describe('消息编辑重发工具', () => {
  it('只允许编辑已落库的真实用户消息', () => {
    expect(canEditMessage(message())).toBe(true)
    expect(canEditMessage(message({ id: -1, pending: true }))).toBe(false)
    expect(canEditMessage(message({ streaming: true }))).toBe(false)
    expect(canEditMessage(message({ role: 'assistant' }))).toBe(false)
    expect(canEditMessage(message({ role: 'notice' }))).toBe(false)
  })

  it('编辑文本去掉首尾空白，空内容不提交', () => {
    expect(normalizeEditText('  调整后的问题  ')).toBe('调整后的问题')
    expect(normalizeEditText('   ')).toBeNull()
    expect(normalizeEditText('\n\t')).toBeNull()
  })
})
