/**
 * @name chat.stop.test.ts
 * @description 自动化测试：P0-3 停止生成接口
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * P0-3 停止生成（服务端能力）
 *
 * 对应 ADR-0004 §5 P0-3、§8 U-04：
 * - 生成中可停止；需要服务端 stop 能力（当前只有删除会话时才停止运行时）；
 * - 停止后已生成内容必须保留，并可在界面标记「已停止」。
 */
import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v051-stop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let tokenA: string
let tokenB: string
const ownerIds: string[] = []

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function register(suffix: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${suffix}@colax.regress.v051.test`,
      password: 'password-123',
      displayName: `停止回归 ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

async function createSession(token: string, title = '停止生成回归'): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(token),
    payload: { title },
  })
  expect(response.statusCode).toBe(201)
  return response.json().session.id as string
}

async function appendEvent(token: string, sessionId: string, type: string, payload: object) {
  return app.inject({
    method: 'POST',
    url: `/sessions/${sessionId}/events`,
    headers: bearer(token),
    payload: { type, payload },
  })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  tokenA = await register('a')
  tokenB = await register('b')
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('P0-3 停止生成接口', () => {
  it('未登录调用停止接口返回 401', async () => {
    const id = await createSession(tokenA)
    const response = await app.inject({ method: 'POST', url: `/openbot/chat/sessions/${id}/stop` })
    expect(response.statusCode, '停止接口必须要求登录').toBe(401)
  })

  it('对空闲会话执行停止是幂等成功，不报 404/405', async () => {
    const id = await createSession(tokenA)
    const response = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${id}/stop`,
      headers: bearer(tokenA),
    })
    expect(
      response.statusCode,
      '空闲会话调用停止应当成功（200/204 均可），当前说明服务端还没有 stop 能力',
    ).toBeLessThan(300)
    expect(response.statusCode).not.toBe(404)
  })

  it('停止会话不删除已产生的消息内容', async () => {
    const id = await createSession(tokenA)
    expect(
      (await appendEvent(tokenA, id, 'chat/user', { text: '讲一个很长的故事' })).statusCode,
    ).toBe(201)
    expect(
      (await appendEvent(tokenA, id, 'chat/assistant', { text: '从前有座山，山里有座庙……' }))
        .statusCode,
    ).toBe(201)

    const stopped = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${id}/stop`,
      headers: bearer(tokenA),
    })
    expect(stopped.statusCode, '停止生成失败').toBeLessThan(300)

    const messages = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(tokenA),
    })
    expect(messages.statusCode).toBe(200)
    const list = messages.json().messages as Array<{ role: string; text: string }>
    expect(
      list.map((item) => item.role),
      '停止后已产生的用户与 AI 消息都应保留',
    ).toEqual(['user', 'assistant'])
    expect(list[1]?.text, '停止不应清空已生成的半段内容').toContain('从前有座山')
  })

  it('不能停止别人的会话，返回 404 而不是 403', async () => {
    const foreign = await createSession(tokenB)
    const response = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${foreign}/stop`,
      headers: bearer(tokenA),
    })
    expect(response.statusCode, '停止他人会话应按不存在处理（404），不泄露会话存在性').toBe(404)
    expect(response.json().error.code).toBe('SESSION_NOT_FOUND')
  })

  it('停止不存在的会话返回 404', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/openbot/chat/sessions/00000000-0000-4000-8000-000000000000/stop',
      headers: bearer(tokenA),
    })
    expect(response.statusCode).toBe(404)
  })
})
