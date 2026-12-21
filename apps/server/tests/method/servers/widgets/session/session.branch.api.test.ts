/**
 * @name session.branch.api.test.ts
 * @description 自动化测试：消息编辑分支接口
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

const PREFIX = `v052-session-branch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

let app: FastifyInstance
let token: string
let otherToken: string
let sourceId: string
let fileId: string
let agentId: string
let firstUserId: number
let secondUserId: number
let assistantEventId: number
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
      email: `${PREFIX}-${tag}@colax.regress.v052.test`,
      password: 'password-123',
      displayName: `分支回归 ${tag}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id)
  return body.tokens.accessToken as string
}

async function append(type: string, payload: Record<string, unknown>): Promise<number> {
  const response = await app.inject({
    method: 'POST',
    url: `/sessions/${sourceId}/events`,
    headers: bearer(),
    payload: { type, payload },
  })
  expect(response.statusCode).toBe(201)
  return response.json().event.id as number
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
    payload: {
      title: '分支源会话',
      permissionPreset: 'workspace-write',
      providerKind: 'deepseek',
      model: 'deepseek-chat',
    },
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

  const agent = await app.inject({
    method: 'POST',
    url: '/openbot/assets/agents',
    headers: bearer(),
    payload: { name: `分支成员-${PREFIX}` },
  })
  expect(agent.statusCode).toBe(201)
  agentId = agent.json().agent.id as string
  const patched = await app.inject({
    method: 'PATCH',
    url: `/sessions/${sourceId}`,
    headers: bearer(),
    payload: {
      agentIds: [agentId],
      attachments: [
        { name: 'pixel.png', path: `file:${fileId}`, kind: 'image', size: PIXEL.length },
      ],
    },
  })
  expect(patched.statusCode).toBe(200)

  firstUserId = await append('chat/user', { text: '第一句' })
  assistantEventId = await append('chat/assistant', { text: '第一回复', model: 'mock' })
  secondUserId = await append('chat/user', { text: '第二句待编辑' })
  await append('chat/assistant', { text: '第二回复', model: 'mock' })
  await append('chat/notice', { kind: 'command', status: 'done', title: '尾部通知' })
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

async function listMessages(sessionId: string): Promise<Array<{ role: string; text: string }>> {
  const response = await app.inject({
    method: 'GET',
    url: `/openbot/chat/sessions/${sessionId}/messages`,
    headers: bearer(),
  })
  expect(response.statusCode).toBe(200)
  const messages = response.json().messages as Array<{ role: string; text: string }>
  return messages.map((item) => ({ role: item.role, text: item.text }))
}

describe('消息编辑分支接口', () => {
  it('未登录 401、他人会话 404、非法参数 400', async () => {
    const anonymous = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      payload: { beforeEventId: secondUserId },
    })
    expect(anonymous.statusCode).toBe(401)

    const other = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      headers: bearer(otherToken),
      payload: { beforeEventId: secondUserId },
    })
    expect(other.statusCode).toBe(404)

    const invalid = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      headers: bearer(),
      payload: { beforeEventId: 'bad' },
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('事件不属于源会话 404，非用户消息事件 400', async () => {
    const foreign = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      headers: bearer(),
      payload: { beforeEventId: 999_999_999 },
    })
    expect(foreign.statusCode).toBe(404)

    const nonUser = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      headers: bearer(),
      payload: { beforeEventId: assistantEventId },
    })
    expect(nonUser.statusCode).toBe(400)
    expect(nonUser.json().error.code).toBe('SESSION_EVENT_NOT_USER')
  })

  it('只复制目标用户消息之前的历史，源会话保持不变', async () => {
    const branched = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      headers: bearer(),
      payload: { beforeEventId: secondUserId },
    })
    expect(branched.statusCode).toBe(201)
    const session = branched.json().session as {
      id: string
      title: string
      permissionPreset: string
      providerKind: string
      model: string
      planMode: boolean
      agentIds: string[]
      attachments: Array<{ path: string; kind: string }>
    }
    sessionIds.push(session.id)
    expect(session.id).not.toBe(sourceId)
    expect(session.title).toBe('分支源会话 分支')
    expect(session.permissionPreset).toBe('workspace-write')
    expect(session.providerKind).toBe('deepseek')
    expect(session.model).toBe('deepseek-chat')
    expect(session.planMode).toBe(false)
    expect(session.agentIds).toEqual([agentId])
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
    const sourceContent = await app.inject({
      method: 'GET',
      url: `/sessions/${sourceId}/files/${fileId}/content`,
      headers: bearer(),
    })
    expect(sourceContent.statusCode).toBe(200)

    const branchMessages = await listMessages(session.id)
    expect(branchMessages).toEqual([
      { role: 'user', text: '第一句' },
      { role: 'assistant', text: '第一回复' },
    ])
    const sourceMessages = await listMessages(sourceId)
    expect(sourceMessages.map((item) => item.text)).toEqual([
      '第一句',
      '第一回复',
      '第二句待编辑',
      '第二回复',
      '尾部通知',
    ])
  })

  it('已删除会话返回 404', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(),
      payload: { title: '等待删除的会话' },
    })
    expect(created.statusCode).toBe(201)
    const deletedId = created.json().session.id as string
    const appended = await app.inject({
      method: 'POST',
      url: `/sessions/${deletedId}/events`,
      headers: bearer(),
      payload: { type: 'chat/user', payload: { text: '将被删除' } },
    })
    expect(appended.statusCode).toBe(201)
    const removed = await app.inject({
      method: 'DELETE',
      url: `/sessions/${deletedId}`,
      headers: bearer(),
    })
    expect(removed.statusCode).toBe(204)
    const branched = await app.inject({
      method: 'POST',
      url: `/sessions/${deletedId}/branch`,
      headers: bearer(),
      payload: { beforeEventId: appended.json().event.id },
    })
    expect(branched.statusCode).toBe(404)
  })

  it('可以从第一条用户消息前创建空历史分支，随后写入编辑后的消息', async () => {
    const branched = await app.inject({
      method: 'POST',
      url: `/sessions/${sourceId}/branch`,
      headers: bearer(),
      payload: { beforeEventId: firstUserId },
    })
    expect(branched.statusCode).toBe(201)
    const branchId = branched.json().session.id as string
    sessionIds.push(branchId)
    expect(await listMessages(branchId)).toEqual([])

    const appended = await app.inject({
      method: 'POST',
      url: `/sessions/${branchId}/events`,
      headers: bearer(),
      payload: { type: 'chat/user', payload: { text: '编辑后的第一句' } },
    })
    expect(appended.statusCode).toBe(201)
    expect(await listMessages(branchId)).toEqual([{ role: 'user', text: '编辑后的第一句' }])
    expect((await listMessages(sourceId)).map((item) => item.text)).toEqual([
      '第一句',
      '第一回复',
      '第二句待编辑',
      '第二回复',
      '尾部通知',
    ])
  })
})
