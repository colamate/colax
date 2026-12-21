/**
 * @name preferences-session.test.ts
 * @description 自动化测试：最近会话记忆
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { readLastSessionId, rememberSessionId } from '@/common/config/preferences'

function memoryStorage(
  initial: Record<string, string> = {},
): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const store = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
  }
}

describe('最近会话记忆', () => {
  it('无记录时返回 null', () => {
    expect(readLastSessionId(memoryStorage())).toBeNull()
  })

  it('写入后可读回，null 表示清除', () => {
    const storage = memoryStorage()
    rememberSessionId('s1', storage)
    expect(readLastSessionId(storage)).toBe('s1')
    rememberSessionId(null, storage)
    expect(readLastSessionId(storage)).toBeNull()
  })

  it('存储不可用时不抛异常', () => {
    expect(readLastSessionId(undefined)).toBeNull()
    expect(() => rememberSessionId('s1', undefined)).not.toThrow()
  })
})
