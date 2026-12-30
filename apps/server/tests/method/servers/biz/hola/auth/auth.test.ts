/**
 * @name auth.test.ts
 * @description 自动化测试：注册邮箱校验门、登录、刷新、登出与限流。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { like, eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { hash as argon2Hash } from '@node-rs/argon2'

import { env } from '@common/libs/env.js'
import { db } from '@common/database/client.js'
import { users } from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'
import { mailOutbox } from '@support/mail-capture.js'

interface Tokens {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
}

const TEST_EMAIL_DOMAIN = '@colax.auth.test'

let app: FastifyInstance

function uniqueEmail(prefix = 'user'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${TEST_EMAIL_DOMAIN}`
}

async function register(email: string, password = 'password-123') {
  mailOutbox.length = 0
  return app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password, displayName: 'Test User' },
  })
}

/** 走完真实 6 位验证码校验并返回登录 tokens。 */
async function registerAndVerify(email: string, password = 'password-123'): Promise<Tokens> {
  await register(email, password)
  const code = mailOutbox.at(-1)?.code
  expect(code).toMatch(/^\d{6}$/)
  const verify = await app.inject({
    method: 'POST',
    url: '/auth/email/verify',
    payload: { email, code },
  })
  expect(verify.statusCode).toBe(200)
  return (verify.json() as { tokens: Tokens }).tokens
}

function bearer(accessToken: string): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${TEST_EMAIL_DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('POST /auth/register', () => {
  it('creates an unverified account without issuing tokens', async () => {
    const email = uniqueEmail('register')
    const response = await register(email)

    expect(response.statusCode).toBe(201)
    const body = response.json()
    expect(body.user.email).toBe(email)
    expect(body.user.status).toBe('active')
    expect(body.user.emailVerifiedAt).toBeNull()
    expect(body.tokens).toBeUndefined()
    expect(body.verification).toMatchObject({ email, channel: 'code-and-link', expiresIn: 600 })
    expect(mailOutbox).toHaveLength(1)
    expect(mailOutbox[0]?.to).toBe(email)
  })

  it('rejects a duplicate email', async () => {
    const email = uniqueEmail('duplicate')
    await register(email)

    const response = await register(email)
    expect(response.statusCode).toBe(409)
    expect(response.json().error.code).toBe('EMAIL_TAKEN')
  })

  it('validates the payload', async () => {
    const response = await register(uniqueEmail('short'), 'short')

    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('VALIDATION_ERROR')
  })
})

describe('POST /auth/login', () => {
  it('blocks unverified accounts before password checks can issue tokens', async () => {
    const email = uniqueEmail('unverified')
    await register(email)

    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'password-123' },
    })

    expect(response.statusCode).toBe(403)
    expect(response.json().error.code).toBe('EMAIL_NOT_VERIFIED')
  })

  it('rejects wrong credentials', async () => {
    const email = uniqueEmail('wrong')
    await registerAndVerify(email)

    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'not-the-password' },
    })

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('INVALID_CREDENTIALS')
  })

  it('logs in a verified account and exposes the account through /me', async () => {
    const email = uniqueEmail('login')
    await registerAndVerify(email)

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'password-123' },
    })

    expect(login.statusCode).toBe(200)
    const { tokens } = login.json() as { tokens: Tokens }

    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer(tokens.accessToken) })
    expect(me.statusCode).toBe(200)
    expect(me.json().user.email).toBe(email)
    expect(me.json().user.emailVerifiedAt).not.toBeNull()
    expect(me.json().roles).toContain('user')
    expect(me.json().permissions).toContain('session:create')
  })

  it('rehashes legacy Argon2id hashes to PBKDF2 after a successful login', async () => {
    const email = uniqueEmail('legacy')
    await register(email)
    const userId = (
      await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
    )[0]?.id
    expect(userId).toBeDefined()
    const legacyHash = await argon2Hash('password-123', {
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    })
    await db.update(users).set({ passwordHash: legacyHash }).where(eq(users.id, userId!))

    const code = mailOutbox.at(-1)?.code
    await app.inject({ method: 'POST', url: '/auth/email/verify', payload: { email, code } })

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'password-123' },
    })
    expect(login.statusCode).toBe(200)

    const [row] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId!))
      .limit(1)
    expect(row?.passwordHash.startsWith('$pbkdf2-sha256$')).toBe(true)
  })

  it('blocks disabled accounts', async () => {
    const email = uniqueEmail('disabled')
    await register(email)
    const userId = (
      await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
    )[0]?.id
    await db.update(users).set({ status: 'disabled' }).where(eq(users.id, userId!))

    const code = mailOutbox.at(-1)?.code
    const verify = await app.inject({
      method: 'POST',
      url: '/auth/email/verify',
      payload: { email, code },
    })
    expect(verify.statusCode).toBe(403)
    expect(verify.json().error.code).toBe('ACCOUNT_DISABLED')
  })
})

describe('refresh tokens', () => {
  it('rotates the refresh token and invalidates the previous one', async () => {
    const tokens = await registerAndVerify(uniqueEmail('refresh'))

    const first = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: tokens.refreshToken },
    })

    expect(first.statusCode).toBe(200)
    const rotated = (first.json() as { tokens: Tokens }).tokens

    const replay = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: tokens.refreshToken },
    })

    expect(replay.statusCode).toBe(401)
    expect(replay.json().error.code).toBe('INVALID_REFRESH_TOKEN')

    const second = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: rotated.refreshToken },
    })
    expect(second.statusCode).toBe(200)
  })

  it('revokes the refresh token on logout', async () => {
    const tokens = await registerAndVerify(uniqueEmail('logout'))

    const logout = await app.inject({
      method: 'POST',
      url: '/auth/logout',
      payload: { refreshToken: tokens.refreshToken },
    })

    expect(logout.statusCode).toBe(204)

    const refresh = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: tokens.refreshToken },
    })

    expect(refresh.statusCode).toBe(401)
  })
})

describe('manager authentication', () => {
  it('logs the seeded manager in and exposes permissions', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/manager/auth/login',
      payload: { email: env.SEED_MANAGER_EMAIL, password: env.SEED_MANAGER_PASSWORD },
    })

    expect(login.statusCode).toBe(200)
    const { tokens } = login.json() as { tokens: Tokens }

    const me = await app.inject({
      method: 'GET',
      url: '/manager/me',
      headers: bearer(tokens.accessToken),
    })

    expect(me.statusCode).toBe(200)
    expect(me.json().manager.email).toBe(env.SEED_MANAGER_EMAIL)
    expect(me.json().roles).toContain('super_admin')
    expect(me.json().permissions).toContain('user:read')
  })

  it('does not accept a manager token on user endpoints', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/manager/auth/login',
      payload: { email: env.SEED_MANAGER_EMAIL, password: env.SEED_MANAGER_PASSWORD },
    })

    const { tokens } = login.json() as { tokens: Tokens }

    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer(tokens.accessToken) })

    expect(me.statusCode).toBe(401)
  })
})

describe('rate limiting', () => {
  it('rejects requests past the login window', async () => {
    const email = uniqueEmail('rate')
    await registerAndVerify(email)

    let lastStatus = 0

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: 'wrong-password' },
      })
      lastStatus = response.statusCode
    }

    expect(lastStatus).toBe(429)
  })
})
