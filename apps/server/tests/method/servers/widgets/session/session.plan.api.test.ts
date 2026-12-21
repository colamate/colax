/**
 * @name session.plan.api.test.ts
 * @description 自动化测试：计划模式与审阅接口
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
import { saveSessionPlan } from '../../../../../src/servers/widgets/session/session.service.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v035-session-plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let ownerId: string
let sessionId: string
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(value = token): Record<string, string> {
  return { authorization: `Bearer ${value}` }
}

async function register(tag: string): Promise<{ userId: string; token: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${tag}@colax.regress.v035.test`,
      password: 'password-123',
      displayName: `计划回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const first = await register('owner')
  ownerId = first.userId
  token = first.token
  otherToken = (await register('other')).token
  const created = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '计划审阅回归' },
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

describe('计划模式与审阅接口', () => {
  it('未登录 401，他人会话 404', async () => {
    const anonymous = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/plan/mode`,
      payload: { enabled: true },
    })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/plan/mode`,
      headers: bearer(otherToken),
      payload: { enabled: true },
    })
    expect(other.statusCode).toBe(404)
  })

  it('切换计划模式、无计划时拒绝决定、保存后批准退出计划模式', async () => {
    const enabled = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/plan/mode`,
      headers: bearer(),
      payload: { enabled: true },
    })
    expect(enabled.statusCode).toBe(200)
    expect(enabled.json().plan.planMode).toBe(true)

    const notReady = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/plan/decision`,
      headers: bearer(),
      payload: { decision: 'approved' },
    })
    expect(notReady.statusCode).toBe(400)
    expect(notReady.json().error.code).toBe('PLAN_NOT_READY')

    await saveSessionPlan(ownerId, sessionId, '1. 调研\n2. 实施\n3. 回归')
    const approved = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/plan/decision`,
      headers: bearer(),
      payload: { decision: 'approved' },
    })
    expect(approved.statusCode).toBe(200)
    expect(approved.json().plan.planStatus).toBe('approved')
    expect(approved.json().plan.planMode).toBe(false)
    expect(approved.json().plan.planDocument).toContain('2. 实施')

    const invalid = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/plan/decision`,
      headers: bearer(),
      payload: { decision: 'maybe' },
    })
    expect(invalid.statusCode).toBe(400)

    const detail = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}`,
      headers: bearer(),
    })
    expect(detail.json().session.planDocument).toContain('3. 回归')
    expect(detail.json().session.planStatus).toBe('approved')
  })
})
