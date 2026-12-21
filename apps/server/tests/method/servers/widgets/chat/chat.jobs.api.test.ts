/**
 * @name chat.jobs.api.test.ts
 * @description 自动化测试：后台任务接口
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

const PREFIX = `v041-chat-jobs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
      email: `${PREFIX}-${tag}@colax.regress.v041.test`,
      password: 'password-123',
      displayName: `任务回归 ${tag}`,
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
    payload: { title: '后台任务回归' },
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

describe('后台任务接口', () => {
  it('未登录 401，他人会话 404', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/jobs`,
    })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/jobs`,
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(404)
  })

  it('聚合 job 工具事件为后台任务列表', async () => {
    const append = async (type: string, payload: Record<string, unknown>): Promise<void> => {
      const response = await app.inject({
        method: 'POST',
        url: `/sessions/${sessionId}/events`,
        headers: bearer(),
        payload: { type, payload },
      })
      expect(response.statusCode).toBe(201)
    }
    await append('chat/tool-call', {
      callId: 'job-1',
      name: 'job_start',
      arguments: '{"label":"跑测试"}',
    })
    await append('chat/tool-result', {
      callId: 'job-1',
      output: 'all green',
      isError: false,
    })
    const listed = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/jobs`,
      headers: bearer(),
    })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().jobs).toEqual([
      expect.objectContaining({
        id: 'job-1',
        label: '跑测试',
        status: 'done',
        output: 'all green',
      }),
    ])
  })
})
