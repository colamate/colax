/**
 * @name session.pin.api.test.ts
 * @description 自动化测试：会话置顶接口
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { eq, inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v049-pin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let olderId: string
let newerId: string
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
      email: `${PREFIX}-${tag}@colax.regress.v049.test`,
      password: 'password-123',
      displayName: `置顶回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

async function create(title: string, updatedAt: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title },
  })
  expect(response.statusCode).toBe(201)
  const id = response.json().session.id as string
  sessionIds.push(id)
  await db
    .update(holaSessions)
    .set({ updatedAt: new Date(updatedAt) })
    .where(eq(holaSessions.id, id))
  return id
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  token = await register('owner')
  otherToken = await register('other')
  olderId = await create('较旧会话', '2026-12-01T00:00:00.000Z')
  newerId = await create('较新会话', '2026-12-10T00:00:00.000Z')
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

describe('会话置顶接口', () => {
  it('未登录 401、参数错误 400、他人会话 404', async () => {
    const anonymous = await app.inject({
      method: 'PATCH',
      url: `/sessions/${olderId}`,
      payload: { pinned: true },
    })
    expect(anonymous.statusCode).toBe(401)
    const invalid = await app.inject({
      method: 'PATCH',
      url: `/sessions/${olderId}`,
      headers: bearer(),
      payload: { pinned: 'yes' },
    })
    expect(invalid.statusCode).toBe(400)
    const other = await app.inject({
      method: 'PATCH',
      url: `/sessions/${olderId}`,
      headers: bearer(otherToken),
      payload: { pinned: true },
    })
    expect(other.statusCode).toBe(404)
  })

  it('置顶后排到列表首位，取消置顶恢复按更新时间排序', async () => {
    const before = await app.inject({ method: 'GET', url: '/sessions', headers: bearer() })
    expect(before.statusCode).toBe(200)
    expect(before.json().sessions.map((item: { id: string }) => item.id)).toEqual([
      newerId,
      olderId,
    ])

    const pinned = await app.inject({
      method: 'PATCH',
      url: `/sessions/${olderId}`,
      headers: bearer(),
      payload: { pinned: true },
    })
    expect(pinned.statusCode).toBe(200)
    expect(pinned.json().session.pinned).toBe(true)

    const afterPin = await app.inject({ method: 'GET', url: '/sessions', headers: bearer() })
    expect(afterPin.json().sessions.map((item: { id: string }) => item.id)).toEqual([
      olderId,
      newerId,
    ])

    const unpinned = await app.inject({
      method: 'PATCH',
      url: `/sessions/${olderId}`,
      headers: bearer(),
      payload: { pinned: false },
    })
    expect(unpinned.statusCode).toBe(200)
    expect(unpinned.json().session.pinned).toBe(false)

    const afterUnpin = await app.inject({ method: 'GET', url: '/sessions', headers: bearer() })
    expect(afterUnpin.json().sessions.map((item: { id: string }) => item.id)).toEqual([
      newerId,
      olderId,
    ])
  })
})
