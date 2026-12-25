/**
 * @name chat.messages.test.ts
 * @description 自动化测试：P0-2 消息契约
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * P0-2 消息时间与可重生成的基础契约（服务端）
 *
 * 对应 ADR-0004 §5 P0-2、§8 U-03：
 * - 每条消息必须带服务端时间，界面才能显示时间戳；
 * - 最后一条 AI 消息必须能按顺序取回，界面才能「重新生成」。
 *
 * 复制、编辑重发、气泡操作条属于界面行为，见交付说明里的不可自动化清单。
 */
import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { holaSessions, users } from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const PREFIX = `v051-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
      displayName: '消息回归',
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

async function createSession(): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '消息时间回归' },
  })
  expect(response.statusCode).toBe(201)
  return response.json().session.id as string
}

async function appendEvent(sessionId: string, type: string, payload: object) {
  return app.inject({
    method: 'POST',
    url: `/sessions/${sessionId}/events`,
    headers: bearer(),
    payload: { type, payload },
  })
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

describe('P0-2 消息契约', () => {
  it('每条消息都带可显示的服务端时间，且按发生顺序返回', async () => {
    const id = await createSession()
    for (const [type, text] of [
      ['chat/user', '第一条用户消息'],
      ['chat/assistant', '第一条 AI 回复'],
      ['chat/user', '第二条用户消息'],
    ] as const) {
      expect((await appendEvent(id, type, { text })).statusCode).toBe(201)
    }

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const messages = response.json().messages as Array<{
      role: string
      text: string
      createdAt: string
    }>

    expect(messages.map((item) => item.role)).toEqual(['user', 'assistant', 'user'])
    for (const message of messages) {
      expect(message.createdAt, `消息「${message.text}」缺少时间戳`).toEqual(expect.any(String))
      expect(
        Number.isNaN(Date.parse(message.createdAt)),
        `消息「${message.text}」的时间不是合法 ISO 时间：${message.createdAt}`,
      ).toBe(false)
    }
  })

  it('最后一条 AI 消息可被界面定位用于重新生成', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/user', { text: '给我一个方案' })
    await appendEvent(id, 'chat/assistant', { text: '方案 A' })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    const messages = response.json().messages as Array<{ role: string; text: string }>
    const last = messages.at(-1)
    expect(last?.role, '最后一条应为 AI 回复').toBe('assistant')
    expect(last?.text).toBe('方案 A')
  })

  it('助手消息带回实际生成模型、token 用量，旧事件不伪造', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/user', { text: '你是什么模型' })
    await appendEvent(id, 'chat/assistant', { text: '旧回答' })
    await appendEvent(id, 'chat/assistant', {
      text: '新回答',
      model: 'hy4',
      usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120, cacheReadTokens: 30 },
    })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const messages = response.json().messages as Array<{
      role: string
      text: string
      model?: string
      usage?: { totalTokens: number; cacheReadTokens?: number }
    }>
    expect(messages[1]).toMatchObject({ role: 'assistant', text: '旧回答' })
    expect(messages[1]).not.toHaveProperty('model')
    expect(messages[1]).not.toHaveProperty('usage')
    expect(messages[2]).toMatchObject({
      role: 'assistant',
      text: '新回答',
      model: 'hy4',
      usage: { totalTokens: 120, cacheReadTokens: 30 },
    })
  })

  it('语义事件卡片随历史返回', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/notice', {
      kind: 'command',
      status: 'done',
      title: '/compact',
      detail: 'done',
    })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const messages = response.json().messages as Array<{
      role: string
      notice?: { kind: string; status: string; title: string }
    }>
    expect(messages[0]).toMatchObject({
      role: 'notice',
      notice: { kind: 'command', status: 'done', title: '压缩上下文' },
    })
  })

  it('命令进行中与完成事件合并为一张卡片，并翻译旧命令名与结果', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/notice', {
      kind: 'command',
      status: 'running',
      title: '/compact',
    })
    await appendEvent(id, 'chat/notice', {
      kind: 'compaction',
      status: 'running',
      title: '正在压缩上下文',
    })
    await appendEvent(id, 'chat/notice', {
      kind: 'command',
      status: 'done',
      title: '命令执行完成',
      detail: 'Compacted 18 history items (~11590 tokens).',
    })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const messages = response.json().messages as Array<{
      role: string
      text: string
      notice?: { kind: string; status: string; title: string; detail?: string }
    }>
    const commandNotices = messages.filter(
      (item) => item.role === 'notice' && item.notice?.kind === 'command',
    )
    expect(commandNotices).toHaveLength(1)
    expect(commandNotices[0]?.notice).toMatchObject({
      kind: 'command',
      status: 'done',
      title: '压缩上下文',
      detail: '已压缩 18 条历史消息（约 11590 tokens）',
    })
  })

  it('历史消息按 before/limit 分页，返回游标与 hasMore', async () => {
    const id = await createSession()
    for (let index = 1; index <= 5; index += 1) {
      await appendEvent(id, 'chat/user', { text: `消息 ${String(index)}` })
    }
    const first = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages?limit=2`,
      headers: bearer(),
    })
    expect(first.statusCode).toBe(200)
    const firstBody = first.json() as {
      messages: Array<{ text: string }>
      hasMore: boolean
      nextCursor: number
    }
    expect(firstBody.messages.map((item) => item.text)).toEqual(['消息 4', '消息 5'])
    expect(firstBody.hasMore).toBe(true)
    expect(typeof firstBody.nextCursor).toBe('number')

    const second = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages?limit=2&before=${String(firstBody.nextCursor)}`,
      headers: bearer(),
    })
    const secondBody = second.json() as {
      messages: Array<{ text: string }>
      hasMore: boolean
      nextCursor: number
    }
    expect(secondBody.messages.map((item) => item.text)).toEqual(['消息 2', '消息 3'])
    expect(secondBody.hasMore).toBe(true)

    const third = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages?limit=2&before=${String(secondBody.nextCursor)}`,
      headers: bearer(),
    })
    const thirdBody = third.json() as {
      messages: Array<{ text: string }>
      hasMore: boolean
      nextCursor: number | null
    }
    expect(thirdBody.messages.map((item) => item.text)).toEqual(['消息 1'])
    expect(thirdBody.hasMore).toBe(false)
    expect(thirdBody.nextCursor).toBeNull()
  })

  it('返回思考过程与工具调用，并把工具结果合并到对应调用', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/user', { text: '看看目录' })
    await appendEvent(id, 'chat/reasoning', { text: '先列一下文件' })
    await appendEvent(id, 'chat/tool-call', {
      callId: 'call-1',
      name: 'bash',
      arguments: '{"command":"ls"}',
    })
    await appendEvent(id, 'chat/tool-result', {
      callId: 'call-1',
      output: 'a.txt',
      isError: false,
    })
    await appendEvent(id, 'chat/assistant', { text: '目录里只有 **a.txt**' })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    const messages = response.json().messages as Array<{
      role: string
      text: string
      tool?: { callId: string; name: string; output?: string; status: string }
    }>
    expect(messages.map((item) => item.role)).toEqual(['user', 'reasoning', 'tool', 'assistant'])
    expect(messages[1]?.text).toBe('先列一下文件')
    expect(messages[2]?.tool).toMatchObject({
      callId: 'call-1',
      name: 'bash',
      output: 'a.txt',
      status: 'done',
    })
  })

  it('失败事件随历史返回，刷新后仍能看到原因', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/user', { text: '继续' })
    await appendEvent(id, 'chat/reasoning', { text: '模型仍在思考' })
    await appendEvent(id, 'chat/error', {
      code: 'CHAT_FAILED',
      message: '模型响应超时，请稍后重试',
    })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    const messages = response.json().messages as Array<{ role: string; text: string }>
    expect(messages.map((item) => item.role)).toEqual(['user', 'reasoning', 'error'])
    expect(messages.at(-1)?.text).toBe('模型响应超时，请稍后重试')
  })

  it('失败事件随历史返回，刷新后仍能解释本轮为何没有结果', async () => {
    const id = await createSession()
    await appendEvent(id, 'chat/user', { text: '北京天气' })
    await appendEvent(id, 'chat/reasoning', { text: '先查数据' })
    await appendEvent(id, 'chat/error', {
      code: 'CHAT_TIMEOUT',
      message: '模型响应超时，请稍后重试',
    })

    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const messages = response.json().messages as Array<{
      role: string
      text: string
      code?: string
    }>
    expect(messages.map((item) => item.role)).toEqual(['user', 'reasoning', 'error'])
    expect(messages.at(-1)?.text).toBe('模型响应超时，请稍后重试')
    expect(messages.at(-1)?.code).toBe('CHAT_TIMEOUT')
  })

  it('空闲会话的实时进度为空，便于前端停止轮询', async () => {
    const id = await createSession()
    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/live`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().live).toBeNull()
  })

  it('未登录不能读取消息，返回 401', async () => {
    const id = await createSession()
    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/messages`,
    })
    expect(response.statusCode).toBe(401)
  })

  it('未登录不能读取实时进度，返回 401', async () => {
    const id = await createSession()
    const response = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${id}/live`,
    })
    expect(response.statusCode).toBe(401)
  })
})
