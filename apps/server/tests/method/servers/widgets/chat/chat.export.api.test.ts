/**
 * @name chat.export.api.test.ts
 * @description 自动化测试：会话导出接口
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

const PREFIX = `v051-chat-export-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let otherToken: string
let sessionId: string
const ownerIds: string[] = []

function bearer(value = token): Record<string, string> {
  return { authorization: `Bearer ${value}` }
}

async function register(tag: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${tag}@colax.regress.v051.test`,
      password: 'password-123',
      displayName: `导出回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

async function appendEvent(type: string, payload: Record<string, unknown>): Promise<void> {
  const response = await app.inject({
    method: 'POST',
    url: `/sessions/${sessionId}/events`,
    headers: bearer(),
    payload: { type, payload },
  })
  expect(response.statusCode).toBe(201)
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
    payload: { title: '导出回归 / v1' },
  })
  expect(created.statusCode).toBe(201)
  sessionId = created.json().session.id as string
  await appendEvent('chat/user', {
    text: '把当前会话导出出来',
    attachments: [{ name: '需求.md', kind: 'file' }],
  })
  await appendEvent('chat/reasoning', { text: '梳理消息顺序' })
  await appendEvent('chat/assistant', {
    text: '已整理完成。',
    model: 'deepseek-chat',
  })
  await appendEvent('chat/tool-call', {
    callId: 'call-export-1',
    name: 'read_file',
    arguments: '{"path":"README.md"}',
  })
  await appendEvent('chat/tool-result', {
    callId: 'call-export-1',
    output: '# Readme',
    isError: false,
  })
  await appendEvent('chat/notice', {
    kind: 'deliverables',
    status: 'done',
    title: '交付物',
    files: [{ path: 'docs/report.md', added: 10, removed: 1 }],
  })
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('会话导出接口', () => {
  it('未登录 401、他人会话 404、非法格式 400', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/export`,
    })
    expect(anonymous.statusCode).toBe(401)

    const other = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/export`,
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(404)

    const invalid = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/export?format=html`,
      headers: bearer(),
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('默认导出 Markdown：带下载头与完整对话内容', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/export`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/markdown')
    expect(response.headers['content-disposition']).toContain('filename="session.md"')
    expect(response.headers['content-disposition']).toContain(
      `filename*=UTF-8''${encodeURIComponent('导出回归 v1.md')}`,
    )
    const body = response.body
    expect(body).toContain('# 导出回归 / v1')
    expect(body).toContain('## 对话')
    expect(body).toContain('把当前会话导出出来')
    expect(body).toContain('附件：`需求.md`')
    expect(body).toContain('### 思考过程')
    expect(body).toContain('已整理完成。')
    expect(body).toContain('### 工具 · read_file')
    expect(body).toContain('# Readme')
    expect(body).toContain('### 通知 · 交付物')
    expect(body).toContain('- `docs/report.md`（+10 / -1）')
  })

  it('format=json 返回结构化导出数据', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/export?format=json`,
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('application/json')
    expect(response.headers['content-disposition']).toContain(
      `filename*=UTF-8''${encodeURIComponent('导出回归 v1.json')}`,
    )
    const body = response.json() as {
      format: string
      version: number
      session: { id: string; title: string }
      messages: Array<{ role: string; text: string; tool?: { name: string; output?: string } }>
    }
    expect(body.format).toBe('hola.session.export')
    expect(body.version).toBe(1)
    expect(body.session).toMatchObject({ id: sessionId, title: '导出回归 / v1' })
    expect(body.messages.map((item) => item.role)).toEqual([
      'user',
      'reasoning',
      'assistant',
      'tool',
      'notice',
    ])
    const tool = body.messages.find((item) => item.role === 'tool')
    expect(tool?.tool).toMatchObject({ name: 'read_file', output: '# Readme' })
  })
})
