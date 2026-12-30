/**
 * @name password.test.ts
 * @description 自动化测试：PBKDF2 新哈希与存量 Argon2id 校验兼容。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { hash as argon2Hash } from '@node-rs/argon2'
import { describe, expect, it } from 'vitest'

import {
  PBKDF2_ITERATIONS,
  PBKDF2_PREFIX,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from '@common/libs/password.js'

describe('password hashing', () => {
  it('hashes with WebCrypto PBKDF2 and verifies matching passwords', async () => {
    const encoded = await hashPassword('password-123')
    expect(encoded.startsWith(`${PBKDF2_PREFIX}i=${PBKDF2_ITERATIONS}$`)).toBe(true)
    expect(needsPasswordRehash(encoded)).toBe(false)
    await expect(verifyPassword(encoded, 'password-123')).resolves.toBe(true)
    await expect(verifyPassword(encoded, 'password-456')).resolves.toBe(false)
  })

  it('keeps verifying legacy Argon2id hashes and marks them for rehash', async () => {
    const legacy = await argon2Hash('password-123', {
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    })
    expect(legacy.startsWith('$argon2id$')).toBe(true)
    expect(needsPasswordRehash(legacy)).toBe(true)
    await expect(verifyPassword(legacy, 'password-123')).resolves.toBe(true)
    await expect(verifyPassword(legacy, 'wrong-password')).resolves.toBe(false)
  })

  it('rejects corrupted or unknown hash formats', async () => {
    await expect(verifyPassword('plain-text', 'plain-text')).resolves.toBe(false)
    await expect(verifyPassword('$pbkdf2-sha256$i=abc$salt$hash', 'password-123')).resolves.toBe(
      false,
    )
  })
})
