/**
 * @name session.fork.api.test.ts
 * @description 自动化测试：会话分叉接口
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

const PREFIX = `v046-session-fork-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

let app: FastifyInstance
let token: string
let otherToken: string
let sourceId: string
let fileId: string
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
      email: `${PREFIX}-${tag}@colax.regress.v046.test`,
      password: 'password-123',
      displayName: `分叉回归 ${tag}`,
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
    payload: { title: '分叉源会话', permissionPreset: 'read-only' },
  })
  expect(created.statusCode).toBe(201)
  sourceId = created.json().session.id as string
  sessionIds.push(sourceId)

  const uploaded = await app.inject({
    method: 'POST',
    url: `/sessions/${sourceId}/files`,
    headers: bearer(),
    payload: { name: 'pixel.png', mimeType: 'image/png', dataBase64: PIXEL.toString('base64') },
  })
  expect(uploaded.statusCode).toBe(201)
  fileId = uploaded.json().file.id as string
  const patched = await app.inject({
    method: 'PATCH',
    url: `/sessions/${sourceId}`,
    headers: bearer(),
    payload: {
      attachments: [
        { name: 'pixel.png', path: `file:${fileId}`, kind: 'image', size: PIXEL.length },
      ],
    },
  })
  expect(patched.statusCode).toBe(200)

  for (const [type, payload] of [
    ['chat/user', { text: '源消息' }],
    ['chat/assistant', { text: '源回复', model: 'mock' }],
    ['chat/notice', { kind: 'command', status: 'done', title: '源通知' }],
  ] as const) {
    const appended = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/events`,
      headers: bearer(),
      payload: { type, payload },
    })
    expect(appended.statusCode).toBe(201)
  }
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

describe('会话分叉接口', () => {
  it('未登录 401、他人会话 404', async () => {
    const anonymous = await app.inject({ method: 'POST', url: `/sessions/${sourceId}/fork` })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/fork`,
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(404)
  })

  it('复制会话元数据、事件历史、附件与上传文件且源会话不受影响', async () => {
    const forked = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/fork`,
      headers: bearer(),
    })
    expect(forked.statusCode).toBe(201)
    const session = forked.json().session as {
      id: string
      title: string
      permissionPreset: string
      attachments: Array<{ path: string }>
    }
    sessionIds.push(session.id)
    expect(session.id).not.toBe(sourceId)
    expect(session.title).toBe('分叉源会话 副本')
    expect(session.permissionPreset).toBe('read-only')
    expect(session.attachments).toHaveLength(1)
    const copiedPath = session.attachments[0]?.path ?? ''
    expect(copiedPath.startsWith('file:')).toBe(true)
    const copiedFileId = copiedPath.slice('file:'.length)
    expect(copiedFileId).not.toBe(fileId)

    const content = await app.inject({
      method: 'GET',
      url: `/sessions/${session.id}/files/${copiedFileId}/content`,
      headers: bearer(),
    })
    expect(content.statusCode).toBe(200)
    expect(content.rawPayload.equals(PIXEL)).toBe(true)

    const sourceMessages = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${sourceId}/messages`,
      headers: bearer(),
    })
    const forkMessages = await app.inject({
      method: 'GET',
      url: `/openbot/chat/sessions/${session.id}/messages`,
      headers: bearer(),
    })
    const strip = (messages: Array<Record<string, unknown>>) =>
      messages.map((item) => ({ role: item.role, text: item.text }))
    expect(strip(forkMessages.json().messages)).toEqual(strip(sourceMessages.json().messages))
    expect(strip(forkMessages.json().messages)).toHaveLength(3)
  })
})
