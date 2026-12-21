/**
 * @name session.test.ts
 * @description 自动化测试：AUTH_COOKIE_MAX_AGE_SECONDS
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { AUTH_COOKIE_MAX_AGE_SECONDS } from '@common/config/session'

describe('AUTH_COOKIE_MAX_AGE_SECONDS', () => {
  it('expires the product auth cookie one day after sign-in', () => {
    expect(AUTH_COOKIE_MAX_AGE_SECONDS).toBe(24 * 60 * 60)
  })
})
