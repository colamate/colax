/**
 * @name chat.approvals.api.test.ts
 * @description 自动化测试：审批 HTTP 接口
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
import {
  cancelSessionApprovals,
  requestApproval,
} from '../../../../../src/servers/widgets/chat/chat.approvals.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v032-chat-approvals-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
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
      email: `${PREFIX}-${tag}@colax.regress.v032.test`,
      password: 'password-123',
      displayName: `审批回归 ${tag}`,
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
  token = first.token
  const second = await register('other')
  otherToken = second.token
  const created = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '审批接口回归' },
  })
  expect(created.statusCode).toBe(201)
  sessionId = created.json().session.id as string
  sessionIds.push(sessionId)
})

afterAll(async () => {
  cancelSessionApprovals(sessionId)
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

describe('审批 HTTP 接口', () => {
  it('未登录 401；他人会话按 404 处理', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/approvals`,
    })
    expect(anonymous.statusCode).toBe(401)
    const forbidden = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/approvals`,
      headers: bearer(otherToken),
    })
    expect(forbidden.statusCode).toBe(404)
  })

  it('读取待审批、提交决定、重复提交返回 404', async () => {
    const pending = requestApproval(sessionId, {
      requestId: 'req-1',
      toolName: 'bash',
      reason: '执行命令',
      input: '{"command":"ls"}',
    })
    const listed = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/approvals`,
      headers: bearer(),
    })
    expect(listed.statusCode).toBe(200)
    const approvals = listed.json().approvals as Array<{ id: string; toolName: string }>
    expect(approvals).toHaveLength(1)
    expect(approvals[0]?.toolName).toBe('bash')

    const invalid = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/approvals/${approvals[0]!.id}`,
      headers: bearer(),
      payload: { decision: 'maybe' },
    })
    expect(invalid.statusCode).toBe(400)

    const decided = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/approvals/${approvals[0]!.id}`,
      headers: bearer(),
      payload: { decision: 'approved' },
    })
    expect(decided.statusCode).toBe(200)
    expect(decided.json()).toEqual({ resolved: true, decision: 'approved' })
    await expect(pending).resolves.toEqual({ decision: 'approved', source: 'user' })

    const again = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/approvals/${approvals[0]!.id}`,
      headers: bearer(),
      payload: { decision: 'rejected' },
    })
    expect(again.statusCode).toBe(404)
    const after = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/approvals`,
      headers: bearer(),
    })
    expect(after.json().approvals).toEqual([])
  })
})
