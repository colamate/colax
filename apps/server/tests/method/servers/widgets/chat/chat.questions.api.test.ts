/**
 * @name chat.questions.api.test.ts
 * @description 自动化测试：提问 HTTP 接口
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
  cancelSessionQuestions,
  parseQuestionRequest,
  requestQuestion,
} from '../../../../../src/servers/widgets/chat/chat.questions.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v033-chat-questions-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let sessionId: string
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(value = token): Record<string, string> {
  return { authorization: `Bearer ${value}` }
}

async function register(tag: string): Promise<{ token: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${tag}@colax.regress.v033.test`,
      password: 'password-123',
      displayName: `提问回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return { token: body.tokens.accessToken as string }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  token = (await register('owner')).token
  otherToken = (await register('other')).token
  const created = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '提问接口回归' },
  })
  expect(created.statusCode).toBe(201)
  sessionId = created.json().session.id as string
  sessionIds.push(sessionId)
})

afterAll(async () => {
  cancelSessionQuestions(sessionId)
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

describe('提问 HTTP 接口', () => {
  it('未登录 401，他人会话 404', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/questions`,
    })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/questions`,
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(404)
  })

  it('读取待回答、校验参数、批量提交、重复提交 404', async () => {
    const parsed = parseQuestionRequest({
      requestId: 'q-req',
      question: '选择环境',
      options: ['测试', '生产'],
    })
    const pending = requestQuestion(sessionId, parsed)
    const listed = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/questions`,
      headers: bearer(),
    })
    expect(listed.statusCode).toBe(200)
    const questions = listed.json().questions as Array<{ id: string }>
    expect(questions).toHaveLength(1)

    const invalid = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/questions/${questions[0]!.id}`,
      headers: bearer(),
      payload: { answers: [] },
    })
    expect(invalid.statusCode).toBe(400)

    const held = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/questions/${questions[0]!.id}/hold`,
      headers: bearer(),
    })
    expect(held.statusCode).toBe(200)
    expect(held.json().question.timeoutAt).toBeGreaterThan(Date.now())

    const answered = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/questions/${questions[0]!.id}`,
      headers: bearer(),
      payload: {
        answers: [{ questionId: 'q1', selected: ['测试'], text: '备注' }],
      },
    })
    expect(answered.statusCode).toBe(200)
    expect(answered.json()).toEqual({ resolved: true, expired: false })
    await expect(pending).resolves.toEqual({
      cancelled: false,
      answers: [{ questionId: 'q1', selected: ['测试'], text: '备注' }],
    })

    const again = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/questions/${questions[0]!.id}`,
      headers: bearer(),
      payload: { answers: [{ questionId: 'q1', selected: ['测试'] }] },
    })
    expect(again.statusCode).toBe(404)
    const holdAgain = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/questions/${questions[0]!.id}/hold`,
      headers: bearer(),
    })
    expect(holdAgain.statusCode).toBe(404)
  })
})
