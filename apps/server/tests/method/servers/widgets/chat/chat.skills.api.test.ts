/**
 * @name chat.skills.api.test.ts
 * @description 自动化测试：技能斜杠命令
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createServer, type Server } from 'node:http'

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v031-chat-skills-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let server: Server
let baseUrl: string
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

function startMockLlm(): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const mock = createServer((request, response) => {
      let raw = ''
      request.on('data', (chunk) => {
        raw += chunk
      })
      request.on('end', () => {
        const created = Math.floor(Date.now() / 1000)
        const reply = '技能回复完成'
        let stream = false
        try {
          stream = (JSON.parse(raw) as { stream?: boolean }).stream === true
        } catch {
          stream = false
        }
        if (!stream) {
          response.writeHead(200, { 'content-type': 'application/json' })
          response.end(
            JSON.stringify({
              id: 'chatcmpl-mock',
              object: 'chat.completion',
              created,
              model: 'mock-chat',
              choices: [
                { index: 0, message: { role: 'assistant', content: reply }, finish_reason: 'stop' },
              ],
              usage: { prompt_tokens: 8, completion_tokens: 6, total_tokens: 20 },
            }),
          )
          return
        }
        response.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache',
          connection: 'keep-alive',
        })
        const base = {
          id: 'chatcmpl-mock',
          object: 'chat.completion.chunk',
          created,
          model: 'mock-chat',
        }
        const send = (payload: unknown): void => {
          response.write(`data: ${JSON.stringify(payload)}\n\n`)
        }
        send({
          ...base,
          choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }],
        })
        for (const piece of Array.from(reply)) {
          send({ ...base, choices: [{ index: 0, delta: { content: piece }, finish_reason: null }] })
        }
        send({ ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })
        response.write('data: [DONE]\n\n')
        response.end()
      })
    })
    mock.listen(0, '127.0.0.1', () => {
      const address = mock.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      resolve({ server: mock, baseUrl: `http://127.0.0.1:${port}/v1` })
    })
  })
}

function parseFrames(body: string): Array<Record<string, unknown>> {
  return body
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => {
      try {
        return JSON.parse(line.slice('data: '.length)) as Record<string, unknown>
      } catch {
        return {}
      }
    })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const mock = await startMockLlm()
  server = mock.server
  baseUrl = mock.baseUrl

  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}@colax.regress.v031.test`,
      password: 'password-123',
      displayName: '技能命令回归',
    },
  })
  expect(registered.statusCode).toBe(201)
  const body = registered.json()
  ownerIds.push(body.user.id)
  token = body.tokens.accessToken

  const provider = await app.inject({
    method: 'POST',
    url: '/openbot/providers',
    headers: bearer(),
    payload: {
      kind: 'custom',
      label: '技能回归 mock',
      baseUrl,
      apiKey: 'test-key',
      model: 'mock-chat',
      isDefault: true,
      enabled: true,
    },
  })
  expect(provider.statusCode).toBe(201)
})

afterAll(async () => {
  for (const sessionId of sessionIds) {
    await app.inject({ method: 'DELETE', url: `/sessions/${sessionId}`, headers: bearer() })
  }
  const skillsList = await app.inject({
    method: 'GET',
    url: '/openbot/assets/skills',
    headers: bearer(),
  })
  if (skillsList.statusCode === 200) {
    for (const skill of skillsList.json().skills as Array<{ id: string }>) {
      await app.inject({
        method: 'DELETE',
        url: `/openbot/assets/skills/${skill.id}`,
        headers: bearer(),
      })
    }
  }
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  if (server !== undefined) {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  await app.close()
  await closeTestDatabase()
})

describe('技能斜杠命令', () => {
  it(' /name 命中已启用技能：写入 Instructions 通知并展开技能提示词', async () => {
    const skill = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills',
      headers: bearer(),
      payload: {
        name: 'demo-skill',
        config: { instructions: '先检查再修改。' },
        enabled: true,
      },
    })
    expect(skill.statusCode).toBe(201)

    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(),
      payload: { title: '技能命令回归' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string
    sessionIds.push(sessionId)

    const response = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/messages`,
      headers: bearer(),
      payload: { text: '/demo-skill 整理 README' },
    })
    const frames = parseFrames(response.body)
    const notice = frames.find((frame) => frame.type === 'notice') as
      | { notice?: { kind?: string; title?: string; instructions?: string; detail?: string } }
      | undefined
    expect(notice?.notice?.kind).toBe('skill')
    expect(notice?.notice?.title).toBe('Instructions')
    expect(notice?.notice?.detail).toContain('demo-skill')
    expect(notice?.notice?.instructions).toBe('先检查再修改。')

    const history = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sessionId}/messages`,
      headers: bearer(),
    })
    expect(history.statusCode).toBe(200)
    const messages = history.json().messages as Array<{
      role: string
      notice?: { kind?: string }
    }>
    expect(messages.some((item) => item.role === 'notice' && item.notice?.kind === 'skill')).toBe(
      true,
    )
  }, 90_000)

  it('/unknown-skill 未命中技能时返回未知命令而非发给模型', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(),
      payload: { title: '未知技能命令回归' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string
    sessionIds.push(sessionId)

    const response = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/messages`,
      headers: bearer(),
      payload: { text: '/unknown-skill' },
    })
    const frames = parseFrames(response.body)
    const errorFrame = frames.find((frame) => frame.type === 'error') as
      { code?: string; message?: string } | undefined
    expect(errorFrame?.code).toBe('CHAT_UNKNOWN_COMMAND')
    expect(errorFrame?.message).toContain('未知命令')
  })
})
