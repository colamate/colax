/**
 * @name automations.api.test.ts
 * @description 自动化测试：自动化任务接口
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v047-automations-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
const ownerIds: string[] = []

function bearer(value = token): Record<string, string> {
  return { authorization: `Bearer ${value}` }
}

async function register(tag: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${tag}@colax.regress.v047.test`,
      password: 'password-123',
      displayName: `自动化回归 ${tag}`,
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
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('自动化任务接口', () => {
  it('未登录 401、参数错误 400、他人任务 404', async () => {
    const anonymous = await app.inject({ method: 'GET', url: '/openbot/automations' })
    expect(anonymous.statusCode).toBe(401)
    const invalid = await app.inject({
      method: 'POST',
      url: '/openbot/automations',
      headers: bearer(),
      payload: { title: 'x', prompt: 'y', intervalMinutes: 0 },
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('创建、列表、暂停/恢复、运行记录与删除', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/openbot/automations',
      headers: bearer(),
      payload: { title: '每日摘要', prompt: '请总结今天进展', intervalMinutes: 30 },
    })
    expect(created.statusCode).toBe(201)
    const automation = created.json().automation as {
      id: string
      enabled: boolean
      nextRunAt: string | null
    }
    expect(automation.enabled).toBe(true)
    expect(automation.nextRunAt).not.toBeNull()

    const other = await app.inject({
      method: 'POST',
      url: `/openbot/automations/${automation.id}/run`,
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(404)

    const listed = await app.inject({
      method: 'GET',
      url: '/openbot/automations',
      headers: bearer(),
    })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().automations).toHaveLength(1)

    const paused = await app.inject({
      method: 'PATCH',
      url: `/openbot/automations/${automation.id}`,
      headers: bearer(),
      payload: { enabled: false },
    })
    expect(paused.statusCode).toBe(200)
    expect(paused.json().automation.enabled).toBe(false)
    expect(paused.json().automation.nextRunAt).toBeNull()

    const ran = await app.inject({
      method: 'POST',
      url: `/openbot/automations/${automation.id}/run`,
      headers: bearer(),
    })
    expect(ran.statusCode).toBe(201)
    expect(ran.json().run.status).toBe('success')
    expect(ran.json().automation.lastRunAt).not.toBeNull()
    expect(ran.json().automation.runs).toHaveLength(1)

    const resumed = await app.inject({
      method: 'PATCH',
      url: `/openbot/automations/${automation.id}`,
      headers: bearer(),
      payload: { enabled: true },
    })
    expect(resumed.json().automation.enabled).toBe(true)
    expect(resumed.json().automation.nextRunAt).not.toBeNull()

    const removed = await app.inject({
      method: 'DELETE',
      url: `/openbot/automations/${automation.id}`,
      headers: bearer(),
    })
    expect(removed.statusCode).toBe(204)
    const after = await app.inject({
      method: 'GET',
      url: '/openbot/automations',
      headers: bearer(),
    })
    expect(after.json().automations).toEqual([])
  })
})
