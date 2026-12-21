/**
 * @name provider-cipher.test.ts
 * @description 自动化测试：provider API key cipher
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  decryptSecret,
  encryptSecret,
} from '../../../../../src/servers/common/libs/provider-cipher.js'

describe('provider API key cipher', () => {
  it('round-trips a secret without keeping the plaintext in the payload', () => {
    const secret = 'sk-live-1234567890'
    const stored = encryptSecret(secret)
    expect(stored).not.toContain(secret)
    expect(stored.startsWith('v1:')).toBe(true)
    expect(decryptSecret(stored)).toBe(secret)
  })

  it('returns undefined when an encrypted value was tampered with', () => {
    const stored = encryptSecret('sk-live-1234567890')
    const parts = stored.split(':')
    parts[3] = `${parts[3]?.slice(0, -2)}AA`
    expect(decryptSecret(parts.join(':'))).toBeUndefined()
  })

  it('keeps legacy plaintext rows readable', () => {
    expect(decryptSecret('sk-legacy')).toBe('sk-legacy')
    expect(decryptSecret(null)).toBeUndefined()
  })
})
