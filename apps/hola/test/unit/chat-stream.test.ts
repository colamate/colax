/**
 * @name chat-stream.test.ts
 * @description 自动化测试：appendDelta
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { ChatLiveSnapshot, ChatMessage } from '@/widgets/api/interface/sessions'
import {
  appendDelta,
  finishStreaming,
  mergeLiveMessages,
  settleMessage,
} from '@/pages/sessions/lib/chat-stream'

function message(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 1,
    role: 'user',
    text: '你好',
    createdAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  }
}

describe('appendDelta', () => {
  it('同一角色连续增量合并到一条草稿', () => {
    let list = appendDelta([], 'assistant', '你')
    list = appendDelta(list, 'assistant', '好')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ role: 'assistant', text: '你好', streaming: true })
  })

  it('角色切换时新开一条，空增量忽略', () => {
    let list = appendDelta([], 'reasoning', '思考')
    list = appendDelta(list, 'assistant', '回答')
    expect(list.map((item) => item.role)).toEqual(['reasoning', 'assistant'])
    expect(appendDelta(list, 'assistant', '')).toHaveLength(2)
  })
})

describe('settleMessage', () => {
  it('用持久全文替换流式草稿，避免重复', () => {
    const list = settleMessage(
      [message(), ...appendDelta([], 'assistant', '半句')],
      'assistant',
      '完整回答',
    )
    expect(list).toHaveLength(2)
    expect(list[1]).toMatchObject({ role: 'assistant', text: '完整回答', streaming: false })
  })

  it('没有草稿时追加持久消息', () => {
    const list = settleMessage([message()], 'reasoning', '推理')
    expect(list.at(-1)).toMatchObject({ role: 'reasoning', text: '推理' })
  })
})

describe('finishStreaming', () => {
  it('结束时清除草稿标记但保留已收到的文本', () => {
    const list = finishStreaming(appendDelta([message()], 'assistant', '部分'))
    expect(list.at(-1)).toMatchObject({ text: '部分', streaming: false })
  })
})

function live(overrides: Partial<ChatLiveSnapshot> = {}): ChatLiveSnapshot {
  return {
    status: 'running',
    reasoning: '',
    text: '',
    tools: [],
    updatedAt: Date.parse('2026-12-14T12:00:00.000Z'),
    ...overrides,
  }
}

describe('mergeLiveMessages', () => {
  it('空闲时原样返回历史', () => {
    expect(mergeLiveMessages([message()], null)).toHaveLength(1)
  })

  it('把尚未落库的思考与正文追加为流式草稿', () => {
    const list = mergeLiveMessages(
      [message({ id: 1, role: 'user', text: '继续' })],
      live({ reasoning: '正在查看文件', text: '结论是' }),
    )
    expect(list.map((item) => item.role)).toEqual(['user', 'reasoning', 'assistant'])
    expect(list.at(-2)).toMatchObject({ text: '正在查看文件', streaming: true })
    expect(list.at(-1)).toMatchObject({ text: '结论是', streaming: true })
  })

  it('已落库的同名工具不重复添加', () => {
    const tool: ChatMessage = message({
      id: 2,
      role: 'tool',
      text: 'bash',
      tool: { callId: 'c1', name: 'bash', arguments: '{}', status: 'running' },
    })
    const list = mergeLiveMessages(
      [tool],
      live({ tools: [{ callId: 'c1', name: 'bash', status: 'running' }] }),
    )
    expect(list).toHaveLength(1)
  })

  it('落库内容与快照相同则跳过，避免重复气泡', () => {
    const list = mergeLiveMessages(
      [message({ id: 2, role: 'reasoning', text: '同一段' })],
      live({ reasoning: '同一段' }),
    )
    expect(list).toHaveLength(1)
  })
})
