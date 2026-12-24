/**
 * @name sqlite-storage.test.ts
 * @description 本地 SQLite 存储 API 自动化：云端鉴权映射、会话隔离与禁止本地注册登录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'colax-server-sqlite-'))
const sqlitePath = join(dir, 'colax.sqlite')
const CLOUD_API_BASE = 'http://cloud.test'
const originalFetch = globalThis.fetch

interface CloudAccount {
  id: string
  email: string
  status: string
  createdAt: string
}

const ACCOUNTS: Record<string, CloudAccount> = {
  'token-a': {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'a@cloud.test',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  'token-b': {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'b@cloud.test',
    status: 'active',
    createdAt: new Date().toISOString(),
  },
}

describe('SQLite local storage server', () => {
  let app: Awaited<ReturnType<typeof loadApp>>

  beforeAll(async () => {
    process.env.STORAGE_DRIVER = 'sqlite'
    process.env.SQLITE_PATH = sqlitePath
    process.env.CLOUD_API_BASE = CLOUD_API_BASE
    process.env.NODE_ENV = 'test'
    process.env.DSH_DISABLED = 'true'

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url !== `${CLOUD_API_BASE}/me`) {
        return new Response(null, { status: 404 })
      }
      const token = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '')
      const account = token === undefined ? undefined : ACCOUNTS[token]
      if (account === undefined) {
        return Response.json({ error: { code: 'INVALID_TOKEN' } }, { status: 401 })
      }
      return Response.json({ user: account })
    }) as typeof fetch

    app = await loadApp(true)
  })

  afterAll(async () => {
    await app.close()
    await closeSqlite()
    globalThis.fetch = originalFetch
    delete process.env.SQLITE_PATH
    delete process.env.CLOUD_API_BASE
    process.env.STORAGE_DRIVER = 'mysql'
    rmSync(dir, { recursive: true, force: true })
  })

  async function loadApp(seed: boolean) {
    const { buildApp } = await import('@biz/app.js')
    if (seed) {
      const { seedDatabase } = await import('@common/database/seed.js')
      await seedDatabase()
    }
    return buildApp()
  }

  async function closeSqlite(): Promise<void> {
    const { closeDatabase } = await import('@common/database/migrate.js')
    await closeDatabase()
  }

  it('rejects local register/login and points to cloud auth', async () => {
    const register = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'local@test.dev', password: 'password123' },
    })
    expect(register.statusCode).toBe(503)
    expect(register.json().error.code).toBe('CLOUD_AUTH_ONLY')

    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'local@test.dev', password: 'password123' },
    })
    expect(login.statusCode).toBe(503)
    expect(login.json().error.code).toBe('CLOUD_AUTH_ONLY')
  })

  it('validates cloud tokens and provisions the local user row', async () => {
    const missing = await app.inject({ method: 'GET', url: '/me' })
    expect(missing.statusCode).toBe(401)

    const ok = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: 'Bearer token-a' },
    })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().user.email).toBe('a@cloud.test')

    const invalid = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: 'Bearer unknown' },
    })
    expect(invalid.statusCode).toBe(401)
  })

  it('stores sessions in SQLite and keeps owner isolation', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: { authorization: 'Bearer token-a' },
      payload: { title: '本地会话' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string

    const listedA = await app.inject({
      method: 'GET',
      url: '/sessions',
      headers: { authorization: 'Bearer token-a' },
    })
    expect(listedA.statusCode).toBe(200)
    expect(listedA.json().sessions.map((item: { id: string }) => item.id)).toContain(sessionId)

    const listedB = await app.inject({
      method: 'GET',
      url: '/sessions',
      headers: { authorization: 'Bearer token-b' },
    })
    expect(listedB.statusCode).toBe(200)
    expect(listedB.json().sessions.map((item: { id: string }) => item.id)).not.toContain(sessionId)

    const { queryRows } = await import('@common/database/client.js')
    const rows = await queryRows<{ id: string; owner_id: string }>(
      'SELECT id, owner_id FROM hola_sessions WHERE id = ?',
      [sessionId],
    )
    expect(rows).toEqual([{ id: sessionId, owner_id: ACCOUNTS['token-a']!.id }])

    const appended = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/events`,
      headers: { authorization: 'Bearer token-a' },
      payload: { type: 'chat/user', payload: { text: '本地 SQLite 搜索关键词' } },
    })
    expect(appended.statusCode).toBe(201)

    const searched = await app.inject({
      method: 'GET',
      url: '/sessions/search',
      query: { q: '本地 SQLite 搜索关键词' },
      headers: { authorization: 'Bearer token-a' },
    })
    expect(searched.statusCode).toBe(200)
    expect(
      searched.json().sessions.map((item: { id: string }) => item.id),
      'SQLite 下 CAST TEXT 搜索必须命中 chat/user 事件',
    ).toContain(sessionId)
  })
})
