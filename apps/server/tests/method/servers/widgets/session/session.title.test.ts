/**
 * @name session.title.test.ts
 * @description 自动化测试：P0-1 会话标题
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * P0-1 会话标题 + P0-6 空会话不落库（服务端可观测契约）
 *
 * 对应 ADR-0004 §5 P0-1 / P0-6、§8 U-01 / U-02：
 * - 新建会话默认标题「新对话」；
 * - 首条用户消息后自动生成 ≤20 字标题（取消息内容，不覆盖用户改过的名字）；
 * - 标题可改名；任何返回给界面的标题都不含裸 UUID；
 * - 未发消息的空会话不出现在会话列表（U-01「列表不出现空会话」）。
 */
import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v051-title-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

let app: FastifyInstance
let token: string
const ownerIds: string[] = []

function bearer(): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function register() {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}@colax.regress.v051.test`,
      password: 'password-123',
      displayName: '标题回归',
    },
  })
  expect(response.statusCode, '注册测试账号失败，无法继续标题用例').toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

async function createSession(title = '新对话'): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title },
  })
  expect(response.statusCode, '创建会话失败').toBe(201)
  return response.json().session.id as string
}

async function appendUserMessage(sessionId: string, text: string) {
  return app.inject({
    method: 'POST',
    url: `/sessions/${sessionId}/events`,
    headers: bearer(),
    payload: { type: 'chat/user', payload: { text } },
  })
}

async function getSession(sessionId: string) {
  const response = await app.inject({
    method: 'GET',
    url: `/sessions/${sessionId}`,
    headers: bearer(),
  })
  expect(response.statusCode, '读取会话详情失败').toBe(200)
  return response.json().session as { id: string; title: string }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  token = await register()
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('P0-1 会话标题', () => {
  it('新建会话默认标题是「新对话」', async () => {
    const id = await createSession()
    const session = await getSession(id)
    expect(session.title, '新建会话的默认标题应为「新对话」').toBe('新对话')
  })

  it('首条用户消息后自动生成 ≤20 字标题', async () => {
    const id = await createSession()
    const text = '帮我梳理一下 Hola 聊天界面这周要修的所有 P0 缺陷和验收标准'
    expect((await appendUserMessage(id, text)).statusCode).toBe(201)

    const session = await getSession(id)
    expect(session.title, '首条用户消息后标题不应仍是「新对话」').not.toBe('新对话')
    expect(
      session.title.length,
      `自动标题应 ≤20 字，实际为「${session.title}」`,
    ).toBeLessThanOrEqual(20)
    expect(
      text.startsWith(session.title.replace(/…$/, '').slice(0, 8)),
      `自动标题应取自首条消息内容，实际为「${session.title}」`,
    ).toBe(true)
  })

  it('自动标题去掉首尾空白与换行，不把整段文本塞进标题', async () => {
    const id = await createSession()
    const text = '\n\n  先看 401 过期处理，再补停止按钮。  \n'
    expect((await appendUserMessage(id, text)).statusCode).toBe(201)

    const session = await getSession(id)
    expect(session.title, '标题不应包含换行').not.toMatch(/[\r\n]/)
    expect(session.title, '标题不应保留首尾空白').toBe(session.title.trim())
    expect(session.title.length).toBeLessThanOrEqual(20)
  })

  it('用户改过名的会话，首条消息不会覆盖自定义标题', async () => {
    const id = await createSession()
    const renamed = await app.inject({
      method: 'PATCH',
      url: `/sessions/${id}`,
      headers: bearer(),
      payload: { title: '我的自定标题' },
    })
    expect(renamed.statusCode).toBe(200)

    expect((await appendUserMessage(id, '这条消息不应该改掉我手动起的名字')).statusCode).toBe(201)
    const session = await getSession(id)
    expect(session.title, '手动改名的会话不应被首条消息覆盖').toBe('我的自定标题')
  })

  it('标题可改名，并能在列表里读回', async () => {
    const id = await createSession()
    const patched = await app.inject({
      method: 'PATCH',
      url: `/sessions/${id}`,
      headers: bearer(),
      payload: { title: '停止按钮回归' },
    })
    expect(patched.statusCode).toBe(200)

    const list = await app.inject({ method: 'GET', url: '/sessions', headers: bearer() })
    expect(list.statusCode).toBe(200)
    const found = (list.json().sessions as Array<{ id: string; title: string }>).find(
      (item) => item.id === id,
    )
    expect(found?.title, '列表应回读改名后的标题').toBe('停止按钮回归')
  })

  it('空标题被拒绝，且不产生只有空白的会话名', async () => {
    const id = await createSession()
    const response = await app.inject({
      method: 'PATCH',
      url: `/sessions/${id}`,
      headers: bearer(),
      payload: { title: '   ' },
    })
    expect(response.statusCode, '纯空白标题应返回 400').toBe(400)
    expect((await getSession(id)).title).toBe('新对话')
  })

  it('界面拿到的标题里不出现裸 UUID', async () => {
    const id = await createSession()
    expect((await appendUserMessage(id, '生成标题时不要带会话 ID')).statusCode).toBe(201)
    expect((await getSession(id)).title).not.toMatch(UUID_PATTERN)
  })
})

describe('P0-6 空会话不进入历史列表', () => {
  it('只建未发消息的会话不出现在 GET /sessions', async () => {
    const id = await createSession()
    const list = await app.inject({ method: 'GET', url: '/sessions', headers: bearer() })
    expect(list.statusCode).toBe(200)
    const ids = (list.json().sessions as Array<{ id: string }>).map((item) => item.id)
    expect(ids, '未发送任何消息的空会话不应出现在历史列表（U-01）').not.toContain(id)
  })

  it('发出首条消息后会话出现在历史列表', async () => {
    const id = await createSession()
    expect((await appendUserMessage(id, '这条会话应该出现在列表里')).statusCode).toBe(201)
    const list = await app.inject({ method: 'GET', url: '/sessions', headers: bearer() })
    const ids = (list.json().sessions as Array<{ id: string }>).map((item) => item.id)
    expect(ids, '有用户消息的会话应出现在历史列表').toContain(id)
  })
})
