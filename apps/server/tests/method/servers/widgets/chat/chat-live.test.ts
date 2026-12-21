/**
 * @name chat-live.test.ts
 * @description 自动化测试：会话实时快照
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it } from 'vitest'

import {
  clearLiveActivity,
  liveActivity,
  recordLiveFrame,
} from '../../../../../src/servers/widgets/chat/chat-live.js'

/**
 * 实时快照只覆盖“尚未落库”的增量：落库帧到达后必须清空对应缓冲，
 * 否则前端轮询会与历史消息重复显示同一段内容。
 */
describe('会话实时快照', () => {
  const ids: string[] = []

  function id(): string {
    const value = `live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    ids.push(value)
    return value
  }

  afterEach(() => {
    for (const value of ids.splice(0)) clearLiveActivity(value)
  })

  it('累积思考、正文与工具状态', () => {
    const session = id()
    recordLiveFrame(session, { type: 'status', status: 'starting' })
    recordLiveFrame(session, { type: 'reasoning-delta', text: '先查' })
    recordLiveFrame(session, { type: 'reasoning-delta', text: '天气' })
    recordLiveFrame(session, { type: 'tool-call', callId: 'c1', name: 'bash', arguments: '{}' })
    recordLiveFrame(session, { type: 'tool-result', callId: 'c1', output: 'ok', isError: false })
    recordLiveFrame(session, { type: 'assistant-delta', text: '北京晴' })

    const live = liveActivity(session)
    expect(live?.reasoning).toBe('先查天气')
    expect(live?.text).toBe('北京晴')
    expect(live?.tools).toEqual([{ callId: 'c1', name: 'bash', status: 'done' }])
  })

  it('落库帧清空对应缓冲，避免与历史重复', () => {
    const session = id()
    recordLiveFrame(session, { type: 'reasoning-delta', text: '思考中' })
    recordLiveFrame(session, { type: 'reasoning', text: '思考中' })
    expect(liveActivity(session)?.reasoning).toBe('')

    recordLiveFrame(session, { type: 'assistant-delta', text: '回答中' })
    recordLiveFrame(session, { type: 'assistant', text: '回答中' })
    expect(liveActivity(session)?.text).toBe('')
  })

  it('结束帧清空快照', () => {
    const session = id()
    recordLiveFrame(session, { type: 'status', status: 'running' })
    recordLiveFrame(session, { type: 'done' })
    expect(liveActivity(session)).toBeNull()
  })
})
