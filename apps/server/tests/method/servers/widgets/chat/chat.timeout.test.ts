/**
 * @name chat.timeout.test.ts
 * @description 自动化测试：空闲超时看门狗与超时错误文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import { friendlyChatError } from '@widget/chat/chat-errors.js'
import { createIdleWatchdog } from '@widget/chat/chat.timeout.js'

afterEach(() => {
  vi.useRealTimers()
})

describe('createIdleWatchdog', () => {
  it('持续有活动时不会触发超时', async () => {
    vi.useFakeTimers()
    const onTimeout = vi.fn()
    const watchdog = createIdleWatchdog(1000, onTimeout)
    const caught = watchdog.promise.catch((error: unknown) => error)

    for (let index = 0; index < 4; index += 1) {
      vi.advanceTimersByTime(800)
      watchdog.touch()
    }
    expect(onTimeout).not.toHaveBeenCalled()

    watchdog.dispose()
    vi.advanceTimersByTime(5000)
    expect(onTimeout).not.toHaveBeenCalled()
    await expect(Promise.race([caught, Promise.resolve('pending')])).resolves.toBe('pending')
  })

  it('连续超过阈值没有任何活动时触发回调并 reject', async () => {
    vi.useFakeTimers()
    const onTimeout = vi.fn()
    const watchdog = createIdleWatchdog(1000, onTimeout)
    const caught = watchdog.promise.catch((error: unknown) => error)

    vi.advanceTimersByTime(1100)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    const error = await caught
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('本轮空闲超时')
    watchdog.dispose()
  })
})

describe('friendlyChatError timeout', () => {
  const pausedCopy = {
    code: 'CHAT_TIMEOUT',
    message: '本轮已暂停：暂时没有新的进展，当前进度已保留。点击「继续」即可接着完成。',
  }

  it('把超时归一化为 CHAT_TIMEOUT 并给出可继续的优雅提示', () => {
    expect(friendlyChatError('本轮空闲超时')).toEqual(pausedCopy)
    expect(friendlyChatError('模型长时间无响应，已停止本轮')).toEqual(pausedCopy)
    expect(friendlyChatError('request timeout')).toEqual(pausedCopy)
  })
})
