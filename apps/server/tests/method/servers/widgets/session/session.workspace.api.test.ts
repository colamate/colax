/**
 * @name session.workspace.api.test.ts
 * @description 自动化测试：工作区搜索与媒体预览接口
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v044-workspace-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

let app: FastifyInstance
let token: string
let otherToken: string
let sessionId: string
let workspaceDir: string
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
      email: `${PREFIX}-${tag}@colax.regress.v044.test`,
      password: 'password-123',
      displayName: `工作区回归 ${tag}`,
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
  workspaceDir = mkdtempSync(join(tmpdir(), 'hola-workspace-'))
  writeFileSync(join(workspaceDir, 'README.md'), '# 文档标题\n\nhello hola workspace\n')
  writeFileSync(join(workspaceDir, 'pixel.png'), PIXEL)
  const created = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(),
    payload: { title: '工作区搜索回归', workspaceDir },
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
  rmSync(workspaceDir, { recursive: true, force: true })
  await app.close()
  await closeTestDatabase()
})

describe('工作区搜索与媒体预览接口', () => {
  it('未登录 401、他人会话 404、空查询 400、越界路径 403', async () => {
    const anonymous = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/search?q=hello`,
    })
    expect(anonymous.statusCode).toBe(401)
    const other = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/search?q=hello`,
      headers: bearer(otherToken),
    })
    expect(other.statusCode).toBe(404)
    const empty = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/search?q=`,
      headers: bearer(),
    })
    expect(empty.statusCode).toBe(400)
    const outside = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/raw?path=${encodeURIComponent('/etc/hosts')}`,
      headers: bearer(),
    })
    expect(outside.statusCode).toBe(403)
  })

  it('搜索文件名与内容并读取原始媒体字节', async () => {
    const search = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/search?q=hello`,
      headers: bearer(),
    })
    expect(search.statusCode).toBe(200)
    const match = search.json().matches[0] as {
      name: string
      kind: string
      line: number
      snippet: string
    }
    expect(match).toMatchObject({
      name: 'README.md',
      kind: 'file',
      line: 3,
    })
    expect(match.snippet).toContain('hello hola')

    const nameMatch = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/search?q=pixel`,
      headers: bearer(),
    })
    expect(nameMatch.json().matches[0].name).toBe('pixel.png')

    const rawText = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/raw?path=README.md`,
      headers: bearer(),
    })
    expect(rawText.statusCode).toBe(200)
    expect(rawText.headers['content-type']).toContain('text/markdown')
    expect(rawText.body).toContain('hello hola workspace')

    const rawImage = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}/workspace/raw?path=pixel.png`,
      headers: bearer(),
    })
    expect(rawImage.statusCode).toBe(200)
    expect(rawImage.headers['content-type']).toContain('image/png')
    expect(rawImage.rawPayload.equals(PIXEL)).toBe(true)
  })
})
