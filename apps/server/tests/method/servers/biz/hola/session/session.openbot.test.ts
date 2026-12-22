/**
 * @name session.openbot.test.ts
 * @description 自动化测试：POST /sessions with OpenBot context
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { eq, inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import {
  holaSessionAgents,
  holaSessionAttachments,
  holaSessions,
  openbotProjects,
  users,
} from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

/**
 * 需求 v0.2.0 会话管理：一个会话可以绑定目录（projectId + workspaceDir）、
 * 成员 Agents 和附件，并且所有引用都必须属于当前登录用户。
 */
const PREFIX = `openbot-session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let tokenA: string
let tokenB: string
let userIdA: string
let userIdB: string
const createdUserIds: string[] = []

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function register(suffix: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${suffix}@colax.openbot.qa.test`,
      password: 'password-123',
      displayName: `OpenBot Session ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

async function createProject(token: string, label: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/openbot/projects',
    headers: bearer(token),
    payload: { name: `项目 ${label}`, path: `/tmp/${PREFIX}/${label}` },
  })
  expect(response.statusCode).toBe(201)
  return response.json().project.id
}

async function createAgent(token: string, label: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/openbot/assets/agents',
    headers: bearer(token),
    payload: {
      name: `${label}-${Math.random().toString(36).slice(2, 6)}`,
      description: `${label} 成员`,
    },
  })
  expect(response.statusCode).toBe(201)
  return response.json().agent.id
}

async function createSession(token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(token),
    payload,
  })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const a = await register('a')
  const b = await register('b')
  userIdA = a.userId
  userIdB = b.userId
  tokenA = a.token
  tokenB = b.token
  createdUserIds.push(userIdA, userIdB)
})

afterAll(async () => {
  if (createdUserIds.length > 0) {
    const sessions = await db
      .select({ id: holaSessions.id })
      .from(holaSessions)
      .where(inArray(holaSessions.ownerId, createdUserIds))
    const sessionIds = sessions.map((row) => row.id)
    if (sessionIds.length > 0) {
      await db.delete(holaSessionAgents).where(inArray(holaSessionAgents.sessionId, sessionIds))
      await db
        .delete(holaSessionAttachments)
        .where(inArray(holaSessionAttachments.sessionId, sessionIds))
    }
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, createdUserIds))
    await db.delete(openbotProjects).where(inArray(openbotProjects.ownerId, createdUserIds))
    await db.delete(users).where(inArray(users.id, createdUserIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('POST /sessions with OpenBot context', () => {
  it('persists project, workspace directory, member agents and attachments', async () => {
    const projectId = await createProject(tokenA, 'ctx')
    const agentX = await createAgent(tokenA, 'ctx-x')
    const agentY = await createAgent(tokenA, 'ctx-y')

    const created = await createSession(tokenA, {
      title: '配置完整的会话',
      projectId,
      workspaceDir: `/tmp/${PREFIX}/ctx-workdir`,
      agentIds: [agentX, agentY],
      attachments: [
        { name: '需求.md', path: `/tmp/${PREFIX}/req.md`, kind: 'file', size: 128 },
        { name: '截图.png', path: `/tmp/${PREFIX}/shot.png`, kind: 'image' },
      ],
    })
    expect(created.statusCode).toBe(201)
    const session = created.json().session
    expect(session).toMatchObject({
      projectId,
      workspaceDir: `/tmp/${PREFIX}/ctx-workdir`,
      title: '配置完整的会话',
    })
    expect(session.agentIds.toSorted()).toEqual([agentX, agentY].sort())
    expect(session.attachments).toHaveLength(2)
    expect(session.attachments.map((item: { kind: string }) => item.kind).sort()).toEqual([
      'file',
      'image',
    ])

    const detail = await app.inject({
      method: 'GET',
      url: `/sessions/${session.id}`,
      headers: bearer(tokenA),
    })
    expect(detail.statusCode).toBe(200)
    expect(detail.json().session.agentIds.toSorted()).toEqual([agentX, agentY].sort())
    expect(detail.json().session.attachments).toHaveLength(2)
  })

  it('rejects a project owned by someone else with 404 PROJECT_NOT_FOUND', async () => {
    const foreignProject = await createProject(tokenB, 'foreign-proj')
    const response = await createSession(tokenA, { title: '偷用项目', projectId: foreignProject })
    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('PROJECT_NOT_FOUND')
  })

  it('rejects an agent owned by someone else with 404 AGENT_NOT_FOUND', async () => {
    const foreignAgent = await createAgent(tokenB, 'foreign-agent')
    const response = await createSession(tokenA, { title: '偷用成员', agentIds: [foreignAgent] })
    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('AGENT_NOT_FOUND')
  })

  it('rejects a relative workspace directory and more than 20 agents', async () => {
    const relative = await createSession(tokenA, { title: '相对目录', workspaceDir: 'work/dir' })
    expect(relative.statusCode).toBe(400)

    const tooManyAgents = await createSession(tokenA, {
      title: '成员过多',
      agentIds: Array.from({ length: 21 }, () => crypto.randomUUID()),
    })
    expect(tooManyAgents.statusCode).toBe(400)
  })

  it('rejects more than 50 attachments and malformed attachment entries', async () => {
    const tooMany = await createSession(tokenA, {
      title: '附件过多',
      attachments: Array.from({ length: 51 }, (_, index) => ({
        name: `file-${index}`,
        path: `/tmp/${PREFIX}/file-${index}`,
      })),
    })
    expect(tooMany.statusCode).toBe(400)

    const malformed = await createSession(tokenA, {
      title: '附件缺路径',
      attachments: [{ name: '没有路径' }],
    })
    expect(malformed.statusCode).toBe(400)
  })
})

describe('PATCH /sessions/:id OpenBot fields', () => {
  it('replaces the member list and attachment list instead of appending', async () => {
    const agentA1 = await createAgent(tokenA, 'replace-1')
    const agentA2 = await createAgent(tokenA, 'replace-2')
    const created = await createSession(tokenA, {
      title: '替换成员',
      agentIds: [agentA1],
      attachments: [{ name: 'old.txt', path: `/tmp/${PREFIX}/old.txt` }],
    })
    const sessionId = created.json().session.id

    const patched = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
      payload: {
        agentIds: [agentA2],
        attachments: [{ name: 'new.txt', path: `/tmp/${PREFIX}/new.txt` }],
      },
    })
    expect(patched.statusCode).toBe(200)
    const session = patched.json().session
    expect(session.agentIds).toEqual([agentA2])
    expect(session.attachments).toHaveLength(1)
    expect(session.attachments[0].name).toBe('new.txt')

    const rows = await db
      .select({ agentId: holaSessionAgents.agentId })
      .from(holaSessionAgents)
      .where(eq(holaSessionAgents.sessionId, sessionId))
    expect(rows.map((row) => row.agentId)).toEqual([agentA2])
  })

  it('moves a session to another project and keeps workspaceDir in sync', async () => {
    const first = await createProject(tokenA, 'move-a')
    const second = await createProject(tokenA, 'move-b')
    const created = await createSession(tokenA, { title: '换项目', projectId: first })
    expect(created.statusCode).toBe(201)
    const createdSession = created.json().session
    expect(createdSession.workspaceDir).toBe(`/tmp/${PREFIX}/move-a`)
    const sessionId = createdSession.id

    const patched = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
      payload: { projectId: second },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().session.projectId).toBe(second)
    expect(patched.json().session.workspaceDir).toBe(`/tmp/${PREFIX}/move-b`)

    const cleared = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
      payload: { projectId: null },
    })
    expect(cleared.statusCode).toBe(200)
    expect(cleared.json().session.projectId).toBeNull()
    const managed = cleared.json().session.workspaceDir as string
    expect(managed).toContain('/.dsh/workspaces/')
    expect(managed.endsWith(`/${sessionId}`)).toBe(true)

    const backToProject = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
      payload: { projectId: second, workspaceDir: null },
    })
    expect(backToProject.statusCode).toBe(200)
    expect(backToProject.json().session.workspaceDir).toBe(`/tmp/${PREFIX}/move-b`)

    const custom = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
      payload: { workspaceDir: `/tmp/${PREFIX}/move-custom` },
    })
    expect(custom.statusCode).toBe(200)
    expect(custom.json().session.workspaceDir).toBe(`/tmp/${PREFIX}/move-custom`)
  })

  it("hides another owner's session with 404 even when adding valid refs", async () => {
    const projectB = await createProject(tokenB, 'b-project')
    const created = await createSession(tokenB, { title: 'B 的会话', projectId: projectB })
    const sessionB = created.json().session.id
    const agentA = await createAgent(tokenA, 'cross')

    const response = await app.inject({
      method: 'PATCH',
      url: `/sessions/${sessionB}`,
      headers: bearer(tokenA),
      payload: { agentIds: [agentA] },
    })
    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('SESSION_NOT_FOUND')
  })
})

describe('session cleanup', () => {
  it('soft deletes the session and keeps member and attachment rows for audit', async () => {
    const agentId = await createAgent(tokenA, 'cleanup')
    const created = await createSession(tokenA, {
      title: '待删除',
      agentIds: [agentId],
      attachments: [{ name: 'x.txt', path: `/tmp/${PREFIX}/x.txt` }],
    })
    const sessionId = created.json().session.id

    const removed = await app.inject({
      method: 'DELETE',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
    })
    expect(removed.statusCode).toBe(204)

    const members = await db
      .select({ agentId: holaSessionAgents.agentId })
      .from(holaSessionAgents)
      .where(eq(holaSessionAgents.sessionId, sessionId))
    const attachments = await db
      .select({ id: holaSessionAttachments.id })
      .from(holaSessionAttachments)
      .where(eq(holaSessionAttachments.sessionId, sessionId))
    expect(members).toHaveLength(1)
    expect(attachments).toHaveLength(1)

    const [row] = await db
      .select({ deletedAt: holaSessions.deletedAt })
      .from(holaSessions)
      .where(eq(holaSessions.id, sessionId))
      .limit(1)
    expect(row?.deletedAt).not.toBeNull()

    const hidden = await app.inject({
      method: 'GET',
      url: `/sessions/${sessionId}`,
      headers: bearer(tokenA),
    })
    expect(hidden.statusCode).toBe(404)
  })
})
