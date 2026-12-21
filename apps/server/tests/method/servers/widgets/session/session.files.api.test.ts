/**
 * @name session.files.api.test.ts
 * @description 自动化测试：会话文件上传接口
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

const PREFIX = `v037-session-files-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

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
      email: `${PREFIX}-${tag}@colax.regress.v037.test`,
      password: 'password-123',
      displayName: `附件回归 ${tag}`,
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
    payload: { title: '附件上传回归' },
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

describe('会话文件上传接口', () => {
  it('上传失败路径：未登录 401、他人会话 404、非法 base64 400', async () => {
    const anonymous = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/files`,
      payload: { name: 'a.png', mimeType: 'image/png', dataBase64: PIXEL.toString('base64') },
    })
    expect(anonymous.statusCode).toBe(401)

    const other = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/files`,
      headers: bearer(otherToken),
      payload: { name: 'a.png', mimeType: 'image/png', dataBase64: PIXEL.toString('base64') },
    })
    expect(other.statusCode).toBe(404)

    const invalid = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/files`,
      headers: bearer(),
      payload: { name: 'a.png', mimeType: 'image/png', dataBase64: '***' },
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('上传图片并读取鉴权内容；不存在文件 404', async () => {
    const uploaded = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/files`,
      headers: bearer(),
      payload: {
        name: 'pixel.png',
        mimeType: 'image/png',
        dataBase64: PIXEL.toString('base64'),
      },
    })
    expect(uploaded.statusCode).toBe(201)
    const file = uploaded.json().file as { id: string; name: string; size: number }
    expect(file.name).toBe('pixel.png')
    expect(file.size).toBe(PIXEL.length)

    const content = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/files/${file.id}/content`,
      headers: bearer(),
    })
    expect(content.statusCode).toBe(200)
    expect(content.headers['content-type']).toContain('image/png')
    expect(content.rawPayload.equals(PIXEL)).toBe(true)

    const missing = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/files/not-found/content`,
      headers: bearer(),
    })
    expect(missing.statusCode).toBe(404)
  })
})
