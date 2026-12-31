/**
 * @name registration-code.test.ts
 * @description 缺陷回归：先发码、注册时一并校验用户名/邮箱/密码与最新 6 位验证码。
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

const DOMAIN = '@colax.register.test'
let app: FastifyInstance

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${DOMAIN}`
}

async function sendCode(email: string) {
  mailOutbox.length = 0
  return app.inject({
    method: 'POST',
    url: '/auth/email/code',
    payload: { email },
  })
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

describe('注册验证码闭环（缺陷回归）', () => {
  it('发送验证码时不创建账号，且 60 秒内禁止密集重发', async () => {
    const email = uniqueEmail('code-only')
    const sent = await sendCode(email)

    expect(sent.statusCode).toBe(200)
    expect(sent.json().verification).toMatchObject({
      email,
      channel: 'code',
      expiresIn: 600,
      delivery: 'console',
    })
    expect(mailOutbox).toHaveLength(1)
    expect(mailOutbox[0]?.code).toMatch(/^\d{6}$/)
    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
    expect(user).toBeUndefined()

    const tooSoon = await sendCode(email)
    expect(tooSoon.statusCode).toBe(429)
    expect(tooSoon.json().error.code).toBe('VERIFICATION_RATE_LIMITED')
  })

  it('错误验证码注册失败且不创建用户', async () => {
    const email = uniqueEmail('wrong-code')
    await sendCode(email)
    const code = mailOutbox[0]!.code
    const wrong = code === '000000' ? '111111' : '000000'

    const failed = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email, password: 'password-123', displayName: '测试用户', code: wrong },
    })
    expect(failed.statusCode).toBe(400)
    expect(failed.json().error.code).toBe('INVALID_VERIFICATION_CODE')

    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
    expect(user).toBeUndefined()
  })

  it('仅校验同一邮箱最新的验证码，旧验证码注册失败', async () => {
    const email = uniqueEmail('latest-only')
    await sendCode(email)
    const firstCode = mailOutbox[0]!.code

    await db
      .update(emailVerifications)
      .set({ createdAt: new Date(Date.now() - 61_000) })
      .where(eq(emailVerifications.email, email))
    await sendCode(email)
    const latestCode = mailOutbox[0]!.code

    const stale = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email, password: 'password-123', displayName: '测试用户', code: firstCode },
    })
    expect(stale.statusCode).toBe(400)
    expect(stale.json().error.code).toBe('INVALID_VERIFICATION_CODE')

    const ok = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email, password: 'password-123', username: '用户名', code: latestCode },
    })
    expect(ok.statusCode).toBe(201)
    expect(ok.json().user.email).toBe(email)
    expect(ok.json().user.displayName).toBe('用户名')
    expect(ok.json().user.emailVerifiedAt).not.toBeNull()
    expect(ok.json().tokens.accessToken).toEqual(expect.any(String))

    const replayEmail = uniqueEmail('replay')
    await sendCode(replayEmail)
    const replay = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: replayEmail, password: 'password-123', code: latestCode },
    })
    expect(replay.statusCode).toBe(400)
    expect(replay.json().error.code).toBe('INVALID_VERIFICATION_CODE')
  })
})
