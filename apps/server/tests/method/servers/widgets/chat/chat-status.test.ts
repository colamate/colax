/**
 * @name chat-status.test.ts
 * @description 自动化测试：会话运行时状态
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it } from 'vitest'

import {
  clearSessionError,
  markSessionError,
  markSessionRunning,
  memoryRuntime,
  runtimeInfoFromLatest,
} from '@widget/chat/chat-status.js'

const SESSION = 'session-status-test'

afterEach(() => {
  markSessionRunning(SESSION, false)
  clearSessionError(SESSION)
})

describe('会话运行时状态', () => {
  it('进程内状态优先级最高', () => {
    markSessionRunning(SESSION, true)
    expect(memoryRuntime(SESSION)).toEqual({ runtimeState: 'running', lastError: null })

    markSessionRunning(SESSION, false)
    markSessionError(SESSION, { code: 'CHAT_AUTH_FAILED', message: '密钥无效' })
    expect(memoryRuntime(SESSION)).toEqual({ runtimeState: 'error', lastError: '密钥无效' })

    clearSessionError(SESSION)
    expect(memoryRuntime(SESSION)).toBeNull()
  })

  it('持久事件可跨重启恢复异常', () => {
    expect(
      runtimeInfoFromLatest({ type: 'chat/error', payload: { message: '模型不可用' } }, null),
    ).toEqual({ runtimeState: 'error', lastError: '模型不可用' })
  })

  it('空闲超时是可继续的暂停态，不把会话标成红色异常', () => {
    expect(
      runtimeInfoFromLatest(
        {
          type: 'chat/error',
          payload: {
            code: 'CHAT_TIMEOUT',
            message: '本轮已暂停：暂时没有新的进展，当前进度已保留。点击「继续」即可接着完成。',
          },
        },
        null,
      ),
    ).toEqual({ runtimeState: 'idle', lastError: null })
    expect(
      runtimeInfoFromLatest(
        { type: 'chat/error', payload: { message: '模型响应超时，请稍后重试' } },
        null,
      ),
    ).toEqual({ runtimeState: 'idle', lastError: null })
  })

  it('正常结束或停止回到空闲', () => {
    expect(runtimeInfoFromLatest({ type: 'chat/assistant', payload: {} }, null)).toEqual({
      runtimeState: 'idle',
      lastError: null,
    })
    expect(runtimeInfoFromLatest({ type: 'chat/stop', payload: {} }, null)).toEqual({
      runtimeState: 'idle',
      lastError: null,
    })
  })

  it('上次运行未正常结束按异常展示', () => {
    expect(runtimeInfoFromLatest({ type: 'chat/user', payload: {} }, null)).toEqual({
      runtimeState: 'error',
      lastError: '上次运行未正常结束，请重新发送消息',
    })
  })

  it('内存运行中覆盖持久事件', () => {
    const memory = { runtimeState: 'running' as const, lastError: null }
    expect(
      runtimeInfoFromLatest({ type: 'chat/error', payload: { message: '旧错误' } }, memory),
    ).toBe(memory)
  })
})
