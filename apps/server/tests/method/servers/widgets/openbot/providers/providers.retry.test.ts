/**
 * @name providers.retry.test.ts
 * @description 自动化测试：供应商写入事务对 MySQL 死锁/锁等待错误的可重试分类。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { isRetryableProviderLockError } from '@widget/openbot/providers/providers.service.js'

describe('provider lock retry', () => {
  it('识别 MySQL 死锁与锁等待超时并支持嵌套 cause', () => {
    expect(isRetryableProviderLockError({ code: 'ER_LOCK_DEADLOCK' })).toBe(true)
    expect(isRetryableProviderLockError({ errno: 1213 })).toBe(true)
    expect(isRetryableProviderLockError({ code: 'ER_LOCK_WAIT_TIMEOUT' })).toBe(true)
    expect(isRetryableProviderLockError({ errno: 1205 })).toBe(true)
    expect(isRetryableProviderLockError({ cause: { errno: 1213 } })).toBe(true)
    expect(isRetryableProviderLockError({ code: 'ER_DUP_ENTRY', errno: 1062 })).toBe(false)
    expect(isRetryableProviderLockError(new Error('boom'))).toBe(false)
  })
})
