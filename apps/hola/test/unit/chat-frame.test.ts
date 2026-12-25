/**
 * @name chat-frame.test.ts
 * @description 自动化测试：applyChatFrame
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { Dispatch, SetStateAction } from 'react'

import type { ChatFrame, ChatMessage } from '@widget/api/interface/sessions'
import { applyChatFrame, type ChatFrameTargets } from '@pages/sessions/module/chat/chat-frame'

function createTargets(initial: ChatMessage[] = []): {
  targets: ChatFrameTargets
  state: () => {
    messages: ChatMessage[]
    error: string | null
    streaming: boolean
    stopped: boolean
  }
} {
  let messages = initial
  let error: string | null = null
  let streaming = false
  let stopped = false
  const setMessages: Dispatch<SetStateAction<ChatMessage[]>> = (next) => {
    messages = typeof next === 'function' ? next(messages) : next
  }
  const setStreaming: Dispatch<SetStateAction<boolean>> = (next) => {
    streaming = typeof next === 'function' ? next(streaming) : next
  }
  const setStopped: Dispatch<SetStateAction<boolean>> = (next) => {
    stopped = typeof next === 'function' ? next(stopped) : next
  }
  return {
    targets: {
      setMessages,
      setError: (next) => {
        error = next
      },
      setStreaming,
      setStopped,
    },
    state: () => ({ messages, error, streaming, stopped }),
  }
}

function apply(frame: ChatFrame, harness: ReturnType<typeof createTargets>): void {
  applyChatFrame(frame, harness.targets)
}

describe('applyChatFrame', () => {
  it('合并助手增量、工具调用与结果', () => {
    const harness = createTargets()
    apply({ type: 'assistant-delta', text: '你' }, harness)
    apply({ type: 'assistant-delta', text: '好' }, harness)
    apply({ type: 'tool-call', callId: 'c1', name: 'read_file', arguments: '{}' }, harness)
    apply({ type: 'tool-result', callId: 'c1', output: 'ok', isError: false }, harness)
    const state = harness.state()
    expect(state.messages.map((item) => item.role)).toEqual(['assistant', 'tool'])
    expect(state.messages[0]?.text).toBe('你好')
    expect(state.messages[1]?.tool?.status).toBe('done')
    expect(state.messages[1]?.tool?.output).toBe('ok')
  })

  it('notice 追加持久语义卡片，stopped 写入停止标记并关闭流式', () => {
    const harness = createTargets()
    apply(
      {
        type: 'notice',
        notice: { kind: 'subagent', status: 'running', title: '子代理运行中' },
      },
      harness,
    )
    apply({ type: 'stopped' }, harness)
    const state = harness.state()
    expect(state.messages[0]?.role).toBe('notice')
    expect(state.messages[0]?.notice?.kind).toBe('subagent')
    expect(state.messages.at(-1)?.role).toBe('stopped')
    expect(state.streaming).toBe(false)
    expect(state.stopped).toBe(true)
  })

  it('命令进行中与完成帧更新同一张卡片，只保留最终状态', () => {
    const harness = createTargets()
    apply(
      {
        type: 'notice',
        notice: { kind: 'command', status: 'running', title: '压缩上下文' },
      },
      harness,
    )
    apply(
      {
        type: 'notice',
        notice: {
          kind: 'command',
          status: 'done',
          title: '命令执行完成',
          detail: '已压缩 18 条历史消息（约 11590 tokens）',
        },
      },
      harness,
    )
    const notices = harness.state().messages.filter((item) => item.role === 'notice')
    expect(notices).toHaveLength(1)
    expect(notices[0]?.notice).toMatchObject({
      kind: 'command',
      status: 'done',
      title: '压缩上下文',
    })
  })

  it('空闲超时错误帧不弹出红色错误横幅', () => {
    const harness = createTargets()
    apply(
      {
        type: 'error',
        code: 'CHAT_TIMEOUT',
        message: '本轮已暂停：暂时没有新的进展，当前进度已保留。点击「继续」即可接着完成。',
      },
      harness,
    )
    expect(harness.state().error).toBeNull()
    expect(harness.state().streaming).toBe(false)
  })

  it('error 帧写入错误并停止流式', () => {
    const harness = createTargets()
    apply({ type: 'error', message: '模型不可用' }, harness)
    expect(harness.state().error).toBe('模型不可用')
    expect(harness.state().streaming).toBe(false)
  })
})
