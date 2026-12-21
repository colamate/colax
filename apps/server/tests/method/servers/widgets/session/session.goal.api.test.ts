/**
 * @name session.goal.api.test.ts
 * @description 自动化测试：Goal 接口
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

const PREFIX = `v036-session-goal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let sessionId: string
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
      email: `${PREFIX}-${tag}@colax.regress.v036.test`,
      password: 'password-123',
      displayName: `目标回归 ${tag}`,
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
    payload: { title: '目标接口回归' },
  })
  expect(created.statusCode).toBe(201)
  sessionId = created.json().session.id as string
  sessionIds.push(sessionId)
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

describe('Goal 接口', () => {
  it('未登录 401，他人会话 404', async () => {
    const anonymous = await app.inject({
      method: 'PUT',
      url: `/sessions/${sessionId}/goal`,
      payload: { text: '目标' },
    })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'PUT',
      url: `/sessions/${sessionId}/goal`,
      headers: bearer(otherToken),
      payload: { text: '目标' },
    })
    expect(other.statusCode).toBe(404)
  })

  it('设置/暂停/恢复/清除目标并校验参数', async () => {
    const empty = await app.inject({
      method: 'PUT',
      url: `/sessions/${sessionId}/goal`,
      headers: bearer(),
      payload: { text: '' },
    })
    expect(empty.statusCode).toBe(400)

    const noGoal = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/goal/status`,
      headers: bearer(),
      payload: { status: 'paused' },
    })
    expect(noGoal.statusCode).toBe(400)
    expect(noGoal.json().error.code).toBe('GOAL_NOT_SET')

    const created = await app.inject({
      method: 'PUT',
      url: `/sessions/${sessionId}/goal`,
      headers: bearer(),
      payload: { text: '完成 v0.36 发布' },
    })
    expect(created.statusCode).toBe(200)
    expect(created.json().goal).toEqual({
      goalText: '完成 v0.36 发布',
      goalStatus: 'active',
    })

    const paused = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/goal/status`,
      headers: bearer(),
      payload: { status: 'paused' },
    })
    expect(paused.json().goal.goalStatus).toBe('paused')

    const resumed = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/goal/status`,
      headers: bearer(),
      payload: { status: 'active' },
    })
    expect(resumed.json().goal.goalStatus).toBe('active')

    const invalid = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/goal/status`,
      headers: bearer(),
      payload: { status: 'done' },
    })
    expect(invalid.statusCode).toBe(400)

    const cleared = await app.inject({
      method: 'DELETE',
      url: `/sessions/${sessionId}/goal`,
      headers: bearer(),
    })
    expect(cleared.json().goal).toEqual({ goalText: null, goalStatus: null })

    const detail = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}`,
      headers: bearer(),
    })
    expect(detail.json().session.goalText).toBeNull()
  })
})
