/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { AUTH_COOKIE_MAX_AGE_SECONDS } from './session'

describe('AUTH_COOKIE_MAX_AGE_SECONDS', () => {
  it('expires the product auth cookie one day after sign-in', () => {
    expect(AUTH_COOKIE_MAX_AGE_SECONDS).toBe(24 * 60 * 60)
  })
})
