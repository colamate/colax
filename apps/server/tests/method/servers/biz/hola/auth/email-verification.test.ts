/**
 * @name email-verification.test.ts
 * @description 存量未验证账号激活、重发冷却与换邮箱校验闭环自动化测试。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { eq, like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { emailVerifications, userRoles, users } from '@common/database/schema.js'
import { hashPassword } from '@common/libs/password.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'
import { mailOutbox } from '@support/mail-capture.js'

const DOMAIN = '@colax.email.test'

let app: FastifyInstance

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${DOMAIN}`
}

/** 构造存量未验证账号并重发校验码，保持旧账号兼容链路可测。 */
async function createUnverifiedAccount(email: string): Promise<void> {
  const id = randomUUID()
  await db.insert(users).values({
    id,
    email,
    passwordHash: await hashPassword('password-123'),
    displayName: 'Pending User',
    emailVerifiedAt: null,
  })
  await db.insert(userRoles).values({ userId: id, roleCode: 'user' })
  mailOutbox.length = 0
  const resent = await app.inject({
    method: 'POST',
    url: '/auth/email/resend',
    payload: { email },
  })
  expect(resent.statusCode).toBe(204)
}

async function registerVerified(email: string): Promise<{ accessToken: string }> {
  mailOutbox.length = 0
  const sent = await app.inject({
    method: 'POST',
    url: '/auth/email/code',
    payload: { email },
  })
  expect(sent.statusCode).toBe(200)
  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email,
      password: 'password-123',
      username: '已验证用户',
      code: mailOutbox.at(-1)!.code,
    },
  })
  expect(registered.statusCode).toBe(201)
  return registered.json().tokens as { accessToken: string }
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

describe('POST /auth/email/verify（存量未验证账号）', () => {
  it('activates with a 6-digit code and rejects reuse', async () => {
    const email = uniqueEmail('code')
    await createUnverifiedAccount(email)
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

  it('activates with the link token and rejects reuse', async () => {
    const email = uniqueEmail('link')
    await createUnverifiedAccount(email)
    const token = new URL(mailOutbox.at(-1)!.link).searchParams.get('token')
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
    await createUnverifiedAccount(email)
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
    await createUnverifiedAccount(email)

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
    const tokens = await registerVerified(email)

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
