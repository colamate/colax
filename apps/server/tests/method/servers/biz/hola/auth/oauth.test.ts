/**
 * @name oauth.test.ts
 * @description Google / GitHub OAuth 登录注册、身份归并、票据与绑定解绑自动化测试。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { eq, like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { env } from '@common/libs/env.js'
import { db } from '@common/database/client.js'
import { users } from '@common/database/schema.js'
import { hashPassword } from '@common/libs/password.js'
import { exchangeOAuthProfile } from '@widget/auth/oauth.provider.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const DOMAIN = '@colax.oauth.test'
let app: FastifyInstance

const originalEnv = {
  GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
  GITHUB_CLIENT_ID: env.GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET: env.GITHUB_CLIENT_SECRET,
  APP_PUBLIC_URL: env.APP_PUBLIC_URL,
  HOLA_PUBLIC_URL: env.HOLA_PUBLIC_URL,
  OAUTH_PUBLIC_BASE_URL: env.OAUTH_PUBLIC_BASE_URL,
}

let googleUser: { sub: string; email: string; email_verified: boolean; name: string }
let githubUser: { id: number; email: string; name: string }

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${DOMAIN}`
}

function bearer(accessToken: string): Record<string, string> {
  return { authorization: `Bearer ${accessToken}` }
}

/** 将回调 302 的 fragment 解析为一次性票据参数。 */
function parseLanding(location: string | undefined): URLSearchParams {
  expect(location).toBeTruthy()
  const fragment = location!.split('#')[1] ?? ''
  return new URLSearchParams(fragment)
}

function mockFetch() {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'google-access-token' }), { status: 200 })
    }
    if (url.startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
      return new Response(JSON.stringify(googleUser), { status: 200 })
    }
    if (url.startsWith('https://github.com/login/oauth/access_token')) {
      return new Response(JSON.stringify({ access_token: 'github-access-token' }), { status: 200 })
    }
    if (url === 'https://api.github.com/user') {
      const headers = (init?.headers ?? {}) as Record<string, string>
      expect(headers['authorization']).toBe('Bearer github-access-token')
      return new Response(JSON.stringify(githubUser), { status: 200 })
    }
    if (url === 'https://api.github.com/user/emails') {
      return new Response(
        JSON.stringify([{ email: githubUser.email, primary: true, verified: true }]),
        { status: 200 },
      )
    }
    return new Response('not found', { status: 404 })
  })
}

async function startAndCallback(
  provider: 'google' | 'github',
  mode: 'login' | 'bind' = 'login',
  cookie?: string,
  landingApp?: string,
): Promise<{ location: string | undefined; params: URLSearchParams }> {
  const query = new URLSearchParams({ mode, redirect: '/profile' })
  if (landingApp !== undefined) query.set('app', landingApp)
  const start = await app.inject({
    method: 'GET',
    url: `/auth/oauth/${provider}/start?${query.toString()}`,
    ...(cookie ? { headers: { cookie } } : {}),
  })
  expect(start.statusCode).toBe(302)
  const state = new URL(start.headers.location!).searchParams.get('state')!
  const callback = await app.inject({
    method: 'GET',
    url: `/auth/oauth/${provider}/callback?code=test-code&state=${encodeURIComponent(state)}`,
    ...(cookie ? { headers: { cookie } } : {}),
  })
  expect(callback.statusCode).toBe(302)
  return { location: callback.headers.location, params: parseLanding(callback.headers.location) }
}

async function exchangeTicket(ticket: string) {
  return app.inject({
    method: 'POST',
    url: '/auth/oauth/ticket',
    payload: { ticket },
  })
}

beforeAll(async () => {
  await prepareDatabase()
  env.GOOGLE_CLIENT_ID = 'test-google-client'
  env.GOOGLE_CLIENT_SECRET = 'test-google-secret'
  env.GITHUB_CLIENT_ID = 'test-github-client'
  env.GITHUB_CLIENT_SECRET = 'test-github-secret'
  env.APP_PUBLIC_URL = 'http://127.0.0.1:5177'
  env.HOLA_PUBLIC_URL = 'http://127.0.0.1:5175'
  env.OAUTH_PUBLIC_BASE_URL = 'http://127.0.0.1:3000'
  googleUser = {
    sub: `google-sub-${Date.now()}`,
    email: uniqueEmail('google'),
    email_verified: true,
    name: 'Google User',
  }
  githubUser = { id: Date.now(), email: uniqueEmail('github'), name: 'GitHub User' }
  vi.stubGlobal('fetch', mockFetch())
  app = await buildTestApp()
})

afterAll(async () => {
  vi.unstubAllGlobals()
  Object.assign(env, originalEnv)
  await db.delete(users).where(like(users.email, `%${DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('OAuth login / registration', () => {
  it('maps provider network failures to a stable 502 error instead of an uncaught exception', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
    )
    try {
      await expect(exchangeOAuthProfile('google', 'test-code')).rejects.toMatchObject({
        statusCode: 502,
        code: 'OAUTH_EXCHANGE_FAILED',
      })
    } finally {
      vi.stubGlobal('fetch', mockFetch())
    }
  })

  it('lands Hola-initiated OAuth on Hola callback instead of ucenter', async () => {
    const hola = await startAndCallback('google', 'login', undefined, 'hola')
    expect(hola.location).toMatch(/^http:\/\/127\.0\.0\.1:5175\/auth\/callback#/)
    expect(hola.params.get('redirect')).toBe('/profile')
    expect(hola.params.get('mode')).toBe('login')

    const redeemed = await exchangeTicket(hola.params.get('ticket')!)
    expect(redeemed.statusCode).toBe(200)
    expect(redeemed.json().user.email).toBe(googleUser.email)

    const ucenter = await startAndCallback('google')
    expect(ucenter.location).toMatch(/^http:\/\/127\.0\.0\.1:5177\/auth\/callback#/)

    const unknown = await startAndCallback('google', 'login', undefined, 'https://evil.example.com')
    expect(unknown.location).toMatch(/^http:\/\/127\.0\.0\.1:5177\/auth\/callback#/)
  })

  it('creates a verified account for a new Google identity and redeems a one-time ticket', async () => {
    const { params } = await startAndCallback('google')
    expect(params.get('provider')).toBe('google')
    const ticket = params.get('ticket')!
    expect(ticket).toBeTruthy()

    const redeemed = await exchangeTicket(ticket)
    expect(redeemed.statusCode).toBe(200)
    expect(redeemed.json().user.email).toBe(googleUser.email)
    expect(redeemed.json().user.emailVerifiedAt).not.toBeNull()
    expect(redeemed.json().tokens.accessToken).toEqual(expect.any(String))

    const replay = await exchangeTicket(ticket)
    expect(replay.statusCode).toBe(400)
    expect(replay.json().error.code).toBe('OAUTH_STATE_INVALID')
  })

  it('maps the same GitHub identity back to the same account', async () => {
    const first = await startAndCallback('github')
    const redeemed = await exchangeTicket(first.params.get('ticket')!)
    expect(redeemed.statusCode).toBe(200)
    const userId = redeemed.json().user.id as string

    const second = await startAndCallback('github')
    const again = await exchangeTicket(second.params.get('ticket')!)
    expect(again.statusCode).toBe(200)
    expect(again.json().user.id).toBe(userId)
  })

  it('activates an existing unverified email via verified OAuth and clears preset password', async () => {
    const email = uniqueEmail('oauth-unverified')
    const userId = randomUUID()
    await db.insert(users).values({
      id: userId,
      email,
      passwordHash: await hashPassword('password-123'),
      displayName: 'Pending',
      emailVerifiedAt: null,
    })
    googleUser = { ...googleUser, email, sub: `google-unverified-${Date.now()}` }

    const { params } = await startAndCallback('google')
    const redeemed = await exchangeTicket(params.get('ticket')!)
    expect(redeemed.statusCode).toBe(200)
    expect(redeemed.json().user.id).toBe(userId)
    expect(redeemed.json().user.email).toBe(email)
    expect(redeemed.json().user.emailVerifiedAt).not.toBeNull()

    const [row] = await db
      .select({ passwordHash: users.passwordHash, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    expect(row?.emailVerifiedAt).not.toBeNull()
    expect(row?.passwordHash).toBe('')

    const presetPassword = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email, password: 'password-123' },
    })
    expect(presetPassword.statusCode).toBe(401)
    expect(presetPassword.json().error.code).toBe('INVALID_CREDENTIALS')
  })
})

describe('OAuth binding management', () => {
  beforeEach(() => {
    googleUser = {
      sub: `google-bind-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      email: uniqueEmail('google-bind'),
      email_verified: true,
      name: 'Google Bind User',
    }
  })

  it('binds and unbinds a provider for a signed-in user', async () => {
    const { params } = await startAndCallback('google')
    const tokens = (await exchangeTicket(params.get('ticket')!)).json().tokens as {
      accessToken: string
    }
    const auth = bearer(tokens.accessToken)

    githubUser = { ...githubUser, id: Date.now(), email: uniqueEmail('bind-github') }
    const bound = await startAndCallback(
      'github',
      'bind',
      `colax.auth.v1=${encodeURIComponent(JSON.stringify({ accessToken: tokens.accessToken, userId: (await app.inject({ method: 'GET', url: '/me', headers: auth })).json().user.id }))}`,
    )
    expect(bound.params.get('mode')).toBe('bind')

    const providers = await app.inject({
      method: 'GET',
      url: '/auth/oauth/providers',
      headers: auth,
    })
    expect(providers.json().providers).toEqual(
      expect.arrayContaining([expect.objectContaining({ provider: 'github', connected: true })]),
    )

    const unbound = await app.inject({
      method: 'DELETE',
      url: '/auth/oauth/github',
      headers: auth,
    })
    expect(unbound.statusCode).toBe(204)
  })

  it('rejects unbinding the last login method for passwordless accounts', async () => {
    const { params } = await startAndCallback('google')
    const tokens = (await exchangeTicket(params.get('ticket')!)).json().tokens as {
      accessToken: string
    }
    const auth = bearer(tokens.accessToken)

    const unbound = await app.inject({
      method: 'DELETE',
      url: '/auth/oauth/google',
      headers: auth,
    })
    expect(unbound.statusCode).toBe(400)
    expect(unbound.json().error.code).toBe('LAST_LOGIN_METHOD')
  })
})
