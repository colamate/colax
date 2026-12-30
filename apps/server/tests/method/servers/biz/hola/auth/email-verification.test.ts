/**
 * @name email-verification.test.ts
 * @description 邮箱 6 位码/验证链接、重发限流与换邮箱闭环自动化测试。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { eq, like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { emailVerifications, users } from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'
import { mailOutbox } from '@support/mail-capture.js'

const DOMAIN = '@colax.email.test'

let app: FastifyInstance

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${DOMAIN}`
}

async function register(email: string): Promise<void> {
  mailOutbox.length = 0
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'password-123' },
  })
  expect(response.statusCode).toBe(201)
}

function bearer(accessToken: string): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('POST /auth/email/verify', () => {
  it('activates the account with a 6-digit code and issues tokens once', async () => {
    const email = uniqueEmail('code')
    await register(email)
    const code = mailOutbox.at(-1)?.code
    expect(code).toMatch(/^\d{6}$/)

    const first = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, code },
    })
    expect(first.statusCode).toBe(200)
    expect(first.json().user.emailVerifiedAt).not.toBeNull()
    expect(first.json().tokens.accessToken).toEqual(expect.any(String))

    const replay = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, code },
    })
    expect(replay.statusCode).toBe(400)
    expect(replay.json().error.code).toBe('VERIFICATION_EXPIRED')
  })

  it('activates the account with the link token and rejects reuse', async () => {
    const email = uniqueEmail('link')
    await register(email)
    const link = new URL(mailOutbox.at(-1)!.link)
    const token = link.searchParams.get('token')
    expect(token).toBeTruthy()

    const first = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, token },
    })
    expect(first.statusCode).toBe(200)

    const second = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, token },
    })
    expect(second.statusCode).toBe(400)
    expect(second.json().error.code).toBe('VERIFICATION_EXPIRED')

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'password-123' },
    })
    expect(login.statusCode).toBe(200)
  })

  it('rejects invalid codes and locks after repeated failures', async () => {
    const email = uniqueEmail('attempts')
    await register(email)
    const wrong = mailOutbox.at(-1)!.code === '000000' ? '111111' : '000000'

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await app.inject({
        method: 'POST',
        url: '/auth/email/verify',
        payload: { email, code: wrong },
      })
      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe('INVALID_VERIFICATION_CODE')
    }

    const code = mailOutbox.at(-1)!.code
    const blocked = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, code },
    })
    expect(blocked.statusCode).toBe(429)
    expect(blocked.json().error.code).toBe('VERIFICATION_EXPIRED')
  })
})

describe('POST /auth/email/resend', () => {
  it('enforces cooldown between resends', async () => {
    const email = uniqueEmail('resend')
    await register(email)

    // 将注册时的验证记录前移超过冷却窗口，模拟用户未收到邮件后申请重发。
    await db
      .update(emailVerifications)
      .set({ createdAt: new Date(Date.now() - 61_000) })
      .where(eq(emailVerifications.email, email))

    const first = await app.inject({
      method: 'POST',
      url: '/auth/email/resend',
      payload: { email },
    })
    expect(first.statusCode).toBe(204)
    expect(mailOutbox).toHaveLength(2)

    const second = await app.inject({
      method: 'POST',
      url: '/auth/email/resend',
      payload: { email },
    })
    expect(second.statusCode).toBe(429)
    expect(second.json().error.code).toBe('VERIFICATION_RATE_LIMITED')
  })
})

describe('email change flow', () => {
  it('requires verification of the new email before applying it', async () => {
    const email = uniqueEmail('change-old')
    const newEmail = uniqueEmail('change-new')
    await register(email)
    const code = mailOutbox.at(-1)!.code
    const verified = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, code },
    })
    const tokens = verified.json().tokens as { accessToken: string }

    const requested = await app.inject({
      method: 'POST',
      url: '/auth/email/change-request',
      headers: bearer(tokens.accessToken),
      payload: { newEmail },
    })
    expect(requested.statusCode).toBe(204)
    expect(mailOutbox.at(-1)?.to).toBe(newEmail)

    const beforeConfirm = await app.inject({
      method: 'GET',
      url: '/me',
      headers: bearer(tokens.accessToken),
    })
    expect(beforeConfirm.json().user.email).toBe(email)

    const confirmed = await app.inject({
      method: 'POST',
      url: '/auth/email/change-confirm',
      headers: bearer(tokens.accessToken),
      payload: { newEmail, code: mailOutbox.at(-1)!.code },
    })
    expect(confirmed.statusCode).toBe(200)
    expect(confirmed.json().user.email).toBe(newEmail)
    expect(confirmed.json().user.emailVerifiedAt).not.toBeNull()
  })
})
