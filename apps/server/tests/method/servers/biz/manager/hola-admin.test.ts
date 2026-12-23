/**
 * @name hola-admin.test.ts
 * @description 自动化测试：Alpha Admin 的 Hola 会话看板/日志与运营商管理
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { env } from '@common/libs/env.js'
import { db } from '@common/database/client.js'
import {
  auditLogs,
  holaSessions,
  managerRoles,
  managers,
  operators,
  userRoles,
  users,
} from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const PREFIX = `hola-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const USER_EMAIL = `${PREFIX}@colax.hola-admin.test`
const OPERATOR_CODE = `${PREFIX.replaceAll('-', '_')}`
const OPERATOR_CODE_2 = `${PREFIX.replaceAll('-', '_')}_b`

let app: FastifyInstance
let adminToken: string
let userToken: string
let userId: string
let operatorId: string
let sessionId: string

const createdOperatorIds: string[] = []
const createdSessionIds: string[] = []
const createdUserIds: string[] = []
const createdManagerIds: string[] = []

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()

  const login = await app.inject({
    method: 'POST',
    url: '/manager/auth/login',
    payload: { email: env.SEED_MANAGER_EMAIL, password: env.SEED_MANAGER_PASSWORD },
  })
  expect(login.statusCode).toBe(200)
  adminToken = login.json().tokens.accessToken

  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email: USER_EMAIL, password: 'password-123', displayName: 'Hola Admin 测试用户' },
  })
  expect(registered.statusCode).toBe(201)
  userId = registered.json().user.id
  userToken = registered.json().tokens.accessToken
  createdUserIds.push(userId)
})

afterAll(async () => {
  if (createdSessionIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.id, createdSessionIds))
  }
  if (createdOperatorIds.length > 0) {
    await db.delete(operators).where(inArray(operators.id, createdOperatorIds))
  }
  if (createdUserIds.length > 0) {
    await db.delete(userRoles).where(inArray(userRoles.userId, createdUserIds))
    await db.delete(users).where(inArray(users.id, createdUserIds))
  }
  if (createdManagerIds.length > 0) {
    await db.delete(managerRoles).where(inArray(managerRoles.managerId, createdManagerIds))
    await db.delete(managers).where(inArray(managers.id, createdManagerIds))
  }
  const auditTargets = [
    ...createdUserIds,
    ...createdOperatorIds,
    ...createdSessionIds,
    ...createdManagerIds,
  ]
  if (auditTargets.length > 0) {
    await db.delete(auditLogs).where(inArray(auditLogs.targetId, auditTargets))
  }
  await app.close()
  await closeTestDatabase()
})

async function createOperator(code: string, name: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/manager/hola/operators',
    headers: bearer(adminToken),
    payload: { code, name, contactEmail: `${code}@operator.test` },
  })
  expect(response.statusCode).toBe(201)
  const id = response.json().operator.id as string
  createdOperatorIds.push(id)
  return response.json().operator as { id: string; code: string; name: string }
}

describe('Alpha Admin 运营商管理', () => {
  it('支持运营商增删改查、唯一编码校验与用户归属', async () => {
    const created = await createOperator(OPERATOR_CODE, '华东运营商')
    operatorId = created.id
    expect(created).toMatchObject({ code: OPERATOR_CODE, name: '华东运营商', userCount: 0 })

    const duplicate = await app.inject({
      method: 'POST',
      url: '/manager/hola/operators',
      headers: bearer(adminToken),
      payload: { code: OPERATOR_CODE, name: '重复编码' },
    })
    expect(duplicate.statusCode).toBe(409)
    expect(duplicate.json().error.code).toBe('OPERATOR_CODE_TAKEN')

    const updated = await app.inject({
      method: 'PATCH',
      url: `/manager/hola/operators/${operatorId}`,
      headers: bearer(adminToken),
      payload: { name: '华东运营商（改）', status: 'disabled', contactPhone: '13800000000' },
    })
    expect(updated.statusCode).toBe(200)
    expect(updated.json().operator).toMatchObject({
      name: '华东运营商（改）',
      status: 'disabled',
      contactPhone: '13800000000',
    })

    const assigned = await app.inject({
      method: 'PUT',
      url: `/manager/users/${userId}/operator`,
      headers: bearer(adminToken),
      payload: { operatorId },
    })
    expect(assigned.statusCode).toBe(200)
    expect(assigned.json().user).toMatchObject({
      operatorId,
      operatorName: '华东运营商（改）',
    })

    const filtered = await app.inject({
      method: 'GET',
      url: `/manager/users?operatorId=${operatorId}`,
      headers: bearer(adminToken),
    })
    expect(filtered.statusCode).toBe(200)
    expect(filtered.json().users.map((item: { id: string }) => item.id)).toContain(userId)

    const detail = await app.inject({
      method: 'GET',
      url: `/manager/users/${userId}`,
      headers: bearer(adminToken),
    })
    expect(detail.statusCode).toBe(200)
    expect(detail.json().user).toMatchObject({ operatorId, operatorName: '华东运营商（改）' })
    expect(typeof detail.json().user.sessionCount).toBe('number')

    const listed = await app.inject({
      method: 'GET',
      url: `/manager/hola/operators?query=${encodeURIComponent('华东')}`,
      headers: bearer(adminToken),
    })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().operators).toHaveLength(1)
    expect(listed.json().operators[0].userCount).toBe(1)

    const second = await createOperator(OPERATOR_CODE_2, '华北运营商')
    const removed = await app.inject({
      method: 'DELETE',
      url: `/manager/hola/operators/${second.id}`,
      headers: bearer(adminToken),
    })
    expect(removed.statusCode).toBe(204)
    const missing = await app.inject({
      method: 'GET',
      url: `/manager/hola/operators/${second.id}`,
      headers: bearer(adminToken),
    })
    expect(missing.statusCode).toBe(404)
    expect(missing.json().error.code).toBe('OPERATOR_NOT_FOUND')

    const invalidCode = await app.inject({
      method: 'POST',
      url: '/manager/hola/operators',
      headers: bearer(adminToken),
      payload: { code: 'Invalid Code', name: '非法编码' },
    })
    expect(invalidCode.statusCode).toBe(400)
    expect(invalidCode.json().error.code).toBe('VALIDATION_ERROR')
  })

  it('只读运营角色可看运营商列表但不能新增，缺少权限返回 403', async () => {
    const email = `${PREFIX}-operator@colax.hola-admin.test`
    const created = await app.inject({
      method: 'POST',
      url: '/manager/managers',
      headers: bearer(adminToken),
      payload: {
        email,
        password: 'password-123',
        displayName: 'Hola 只读运营',
        roleCodes: ['operator'],
      },
    })
    expect(created.statusCode).toBe(201)
    createdManagerIds.push(created.json().manager.id)

    const login = await app.inject({
      method: 'POST',
      url: '/manager/auth/login',
      payload: { email, password: 'password-123' },
    })
    expect(login.statusCode).toBe(200)
    const token = login.json().tokens.accessToken as string

    const allowed = await app.inject({
      method: 'GET',
      url: '/manager/hola/operators',
      headers: bearer(token),
    })
    expect(allowed.statusCode).toBe(200)

    const denied = await app.inject({
      method: 'POST',
      url: '/manager/hola/operators',
      headers: bearer(token),
      payload: { code: `${OPERATOR_CODE}_denied`, name: '无权限' },
    })
    expect(denied.statusCode).toBe(403)
    expect(denied.json().error.code).toBe('MISSING_PERMISSION')
  })
})

describe('Alpha Admin Hola 会话看板与日志', () => {
  beforeAll(async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(userToken),
      payload: { title: `${PREFIX} 看板会话`, model: 'deepseek-chat' },
    })
    expect(created.statusCode).toBe(201)
    sessionId = created.json().session.id
    createdSessionIds.push(sessionId)

    for (const event of [
      { type: 'chat/user', payload: { text: '你好，帮我看看看板' } },
      { type: 'chat/assistant', payload: { text: '看板数据已就绪', model: 'deepseek-chat' } },
    ]) {
      const appended = await app.inject({
        method: 'POST',
        url: `/sessions/${sessionId}/events`,
        headers: bearer(userToken),
        payload: event,
      })
      expect(appended.statusCode).toBe(201)
    }
  })

  it('会话看板按四种粒度返回趋势与总计', async () => {
    const today = await app.inject({
      method: 'GET',
      url: '/manager/hola/sessions/dashboard?granularity=today',
      headers: bearer(adminToken),
    })
    expect(today.statusCode).toBe(200)
    const todayBoard = today.json().dashboard
    expect(todayBoard.points).toHaveLength(1)
    expect(todayBoard.totals.users).toBeGreaterThanOrEqual(1)
    expect(todayBoard.totals.sessions).toBeGreaterThanOrEqual(1)

    for (const [granularity, length] of [
      ['day', 7],
      ['week', 8],
      ['month', 6],
    ] as const) {
      const response = await app.inject({
        method: 'GET',
        url: `/manager/hola/sessions/dashboard?granularity=${granularity}`,
        headers: bearer(adminToken),
      })
      expect(response.statusCode).toBe(200)
      expect(response.json().dashboard.points).toHaveLength(length)
    }
  })

  it('运营商看板包含时间趋势与运营商拆分', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/manager/hola/operators/dashboard?granularity=day&operatorId=${operatorId}`,
      headers: bearer(adminToken),
    })
    expect(response.statusCode).toBe(200)
    const dashboard = response.json().dashboard
    expect(dashboard.points).toHaveLength(7)
    expect(dashboard.breakdown).toEqual([
      expect.objectContaining({ operatorId, sessions: 1, users: 1 }),
    ])
  })

  it('会话日志支持按搜索类目检索、详情与对话预览', async () => {
    const byTitle = await app.inject({
      method: 'GET',
      url: `/manager/hola/sessions?searchField=title&query=${encodeURIComponent('看板会话')}`,
      headers: bearer(adminToken),
    })
    expect(byTitle.statusCode).toBe(200)
    const found = byTitle.json().sessions.find((item: { id: string }) => item.id === sessionId)
    expect(found).toMatchObject({
      ownerEmail: USER_EMAIL,
      operatorName: '华东运营商（改）',
      messageCount: 2,
      model: 'deepseek-chat',
    })

    const byUser = await app.inject({
      method: 'GET',
      url: `/manager/hola/sessions?searchField=user&query=${encodeURIComponent(USER_EMAIL)}`,
      headers: bearer(adminToken),
    })
    expect(byUser.statusCode).toBe(200)
    expect(byUser.json().sessions.some((item: { id: string }) => item.id === sessionId)).toBe(true)

    const byModel = await app.inject({
      method: 'GET',
      url: '/manager/hola/sessions?searchField=model&query=deepseek-chat',
      headers: bearer(adminToken),
    })
    expect(byModel.statusCode).toBe(200)
    expect(byModel.json().sessions.some((item: { id: string }) => item.id === sessionId)).toBe(true)

    const detail = await app.inject({
      method: 'GET',
      url: `/manager/hola/sessions/${sessionId}`,
      headers: bearer(adminToken),
    })
    expect(detail.statusCode).toBe(200)
    expect(detail.json().session).toMatchObject({
      id: sessionId,
      messageCount: 2,
      eventCount: 2,
      attachmentCount: 0,
      fileCount: 0,
    })

    const preview = await app.inject({
      method: 'GET',
      url: `/manager/hola/sessions/${sessionId}/preview`,
      headers: bearer(adminToken),
    })
    expect(preview.statusCode).toBe(200)
    expect(preview.json().messages).toEqual([
      expect.objectContaining({ role: 'user', text: '你好，帮我看看看板' }),
      expect.objectContaining({
        role: 'assistant',
        text: '看板数据已就绪',
        model: 'deepseek-chat',
      }),
    ])

    const missing = await app.inject({
      method: 'GET',
      url: '/manager/hola/sessions/00000000-0000-0000-0000-000000000000/preview',
      headers: bearer(adminToken),
    })
    expect(missing.statusCode).toBe(404)
    expect(missing.json().error.code).toBe('SESSION_NOT_FOUND')
  })

  it('未登录访问 Hola 运营接口返回 401', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/manager/hola/sessions/dashboard',
    })
    expect(response.statusCode).toBe(401)
  })
})
