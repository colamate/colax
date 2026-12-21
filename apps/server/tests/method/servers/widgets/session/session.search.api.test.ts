/**
 * @name session.search.api.test.ts
 * @description 自动化测试：会话搜索接口
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v053-session-search-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let sourceId: string
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(value = token): Record<string, string> {
  return { authorization: `Bearer ${value}` }
}

async function register(tag: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${tag}@colax.regress.v053.test`,
      password: 'password-123',
      displayName: `搜索回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  token = await register('owner')
  otherToken = await register('other')
  const created = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '普通标题会话' },
  })
  expect(created.statusCode).toBe(201)
  sourceId = created.json().session.id as string
  sessionIds.push(sourceId)
  const appended = await app.inject({
    method: 'POST',
    url: `/sessions/${sourceId}/events`,
    headers: bearer(),
    payload: { type: 'chat/user', payload: { text: '这里包含 unique-needle 关键词' } },
  })
  expect(appended.statusCode).toBe(201)
})

afterAll(async () => {
  for (const id of sessionIds) {
    await app.inject({ method: 'DELETE', url: `/sessions/${id}`, headers: bearer() })
  }
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('会话搜索接口', () => {
  it('未登录 401、空关键字 400', async () => {
    const anonymous = await app.inject({ method: 'GET', url: '/sessions/search?q=needle' })
    expect(anonymous.statusCode).toBe(401)
    const empty = await app.inject({
      method: 'GET',
      url: '/sessions/search?q=',
      headers: bearer(),
    })
    expect(empty.statusCode).toBe(400)
  })

  it('按消息内容搜索并返回命中片段，他人不可见', async () => {
    const found = await app.inject({
      method: 'GET',
      url: '/sessions/search?q=unique-needle',
      headers: bearer(),
    })
    expect(found.statusCode).toBe(200)
    const sessions = found.json().sessions as Array<{
      id: string
      searchMatch: { snippet: string } | null
    }>
    expect(sessions.map((item) => item.id)).toContain(sourceId)
    const matched = sessions.find((item) => item.id === sourceId)
    expect(matched?.searchMatch?.snippet).toContain('unique-needle')

    const other = await app.inject({
      method: 'GET',
      url: '/sessions/search?q=unique-needle',
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(200)
    expect((other.json().sessions as Array<{ id: string }>).map((item) => item.id)).not.toContain(
      sourceId,
    )
  })

  it('无结果返回空数组；已删除会话不返回', async () => {
    const missing = await app.inject({
      method: 'GET',
      url: '/sessions/search?q=definitely-not-present',
      headers: bearer(),
    })
    expect(missing.statusCode).toBe(200)
    expect(missing.json().sessions).toEqual([])

    const deleted = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(),
      payload: { title: '待删除搜索会话' },
    })
    expect(deleted.statusCode).toBe(201)
    const deletedId = deleted.json().session.id as string
    sessionIds.push(deletedId)
    await app.inject({
      method: 'POST',
      url: `/sessions/${deletedId}/events`,
      headers: bearer(),
      payload: { type: 'chat/user', payload: { text: 'deleted-search-token' } },
    })
    await app.inject({ method: 'DELETE', url: `/sessions/${deletedId}`, headers: bearer() })

    const afterDelete = await app.inject({
      method: 'GET',
      url: '/sessions/search?q=deleted-search-token',
      headers: bearer(),
    })
    expect(afterDelete.statusCode).toBe(200)
    expect(
      (afterDelete.json().sessions as Array<{ id: string }>).map((item) => item.id),
    ).not.toContain(deletedId)
  })
})
