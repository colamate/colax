/**
 * @name openbot.assets.test.ts
 * @description 自动化测试：skills
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import {
  agents,
  mcpServers,
  openbotProjects,
  openbotResources,
  openbotTasks,
  skills,
  users,
} from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

/**
 * 需求 v0.2.0 资产管理：Skill / MCP / Agent / 项目 / 任务 / 资源，
 * 全部按登录用户隔离，跨用户的引用一律 404。
 */
const PREFIX = `openbot-assets-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
      email: `${PREFIX}-${suffix}@colax.openbot.qa.test`,
      password: 'password-123',
      displayName: `OpenBot Assets ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

async function post(token: string, url: string, payload: Record<string, unknown>) {
  return app.inject({ method: 'POST', url, headers: bearer(token), payload })
}

async function createProject(token: string, label: string): Promise<string> {
  const response = await post(token, '/openbot/projects', {
    name: `项目 ${label}`,
    path: `/tmp/${PREFIX}/${label}`,
  })
  expect(response.statusCode).toBe(201)
  return response.json().project.id
}

async function createAgent(token: string, name: string): Promise<string> {
  const response = await post(token, '/openbot/assets/agents', { name })
  expect(response.statusCode).toBe(201)
  return response.json().agent.id
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const a = await register('a')
  const b = await register('b')
  ownerIds.push(a.userId, b.userId)
  tokenA = a.token
  tokenB = b.token
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(openbotTasks).where(inArray(openbotTasks.ownerId, ownerIds))
    await db.delete(openbotResources).where(inArray(openbotResources.ownerId, ownerIds))
    await db.delete(openbotProjects).where(inArray(openbotProjects.ownerId, ownerIds))
    await db.delete(skills).where(inArray(skills.ownerId, ownerIds))
    await db.delete(mcpServers).where(inArray(mcpServers.ownerId, ownerIds))
    await db.delete(agents).where(inArray(agents.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('skills', () => {
  it('creates, lists, updates and deletes a skill for its owner only', async () => {
    const created = await post(tokenA, '/openbot/assets/skills', {
      name: `review-${PREFIX}`,
      source: 'local',
    })
    expect(created.statusCode).toBe(201)
    const skill = created.json().skill
    expect(skill).toMatchObject({ name: `review-${PREFIX}`, source: 'local', enabled: true })

    const listA = await app.inject({
      method: 'GET',
      url: '/openbot/assets/skills',
      headers: bearer(tokenA),
    })
    expect(listA.json().skills.map((row: { id: string }) => row.id)).toContain(skill.id)

    const listB = await app.inject({
      method: 'GET',
      url: '/openbot/assets/skills',
      headers: bearer(tokenB),
    })
    expect(listB.json().skills).toHaveLength(0)

    const patched = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
      payload: { enabled: false },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().skill.enabled).toBe(false)

    const removed = await app.inject({
      method: 'DELETE',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
    })
    expect(removed.statusCode).toBe(204)
  })

  it('rejects a duplicate skill name for the same owner with 409', async () => {
    const name = `dup-skill-${PREFIX}`
    expect((await post(tokenA, '/openbot/assets/skills', { name })).statusCode).toBe(201)
    const second = await post(tokenA, '/openbot/assets/skills', { name })
    expect(second.statusCode).toBe(409)
    expect(second.json().error.code).toBe('SKILL_NAME_TAKEN')
  })

  it('persists registry plugin config, toggles enabled and removes on uninstall', async () => {
    const name = `plugin-web-search-${PREFIX}`
    const config = {
      pluginId: 'web-search',
      displayName: '网页检索',
      endpoint: 'https://search.test/v1',
      maxResults: 8,
    }
    const created = await post(tokenA, '/openbot/assets/skills', {
      name,
      source: 'registry',
      config,
      enabled: true,
    })
    expect(created.statusCode).toBe(201)
    const skill = created.json().skill
    expect(skill).toMatchObject({ name, source: 'registry', config, enabled: true })

    const updatedConfig = {
      ...config,
      endpoint: 'https://updated.test/v1',
      maxResults: 5,
    }
    const patched = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
      payload: { config: updatedConfig, enabled: false },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().skill).toMatchObject({
      source: 'registry',
      config: updatedConfig,
      enabled: false,
    })

    const removed = await app.inject({
      method: 'DELETE',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
    })
    expect(removed.statusCode).toBe(204)
  })

  it('rejects an unknown skill source with 400', async () => {
    const response = await post(tokenA, '/openbot/assets/skills', {
      name: `bad-source-${PREFIX}`,
      source: 'github',
    })
    expect(response.statusCode).toBe(400)
  })
})

describe('mcp servers', () => {
  it('stores transport and config, then toggles enabled', async () => {
    const created = await post(tokenA, '/openbot/assets/mcp-servers', {
      name: `filesystem-${PREFIX}`,
      transport: 'stdio',
      config: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem'] },
    })
    expect(created.statusCode).toBe(201)
    const server = created.json().mcpServer
    expect(server).toMatchObject({ transport: 'stdio', enabled: true })

    const patched = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/mcp-servers/${server.id}`,
      headers: bearer(tokenA),
      payload: {
        enabled: false,
        transport: 'streamable-http',
        config: { url: 'https://mcp.example.test/mcp' },
      },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().mcpServer).toMatchObject({
      enabled: false,
      transport: 'streamable-http',
    })
  })

  it('rejects an unsupported transport with 400', async () => {
    const response = await post(tokenA, '/openbot/assets/mcp-servers', {
      name: `bad-mcp-${PREFIX}`,
      transport: 'websocket',
    })
    expect(response.statusCode).toBe(400)
  })
})

describe('agents', () => {
  it('creates an agent and hides it from other owners', async () => {
    const id = await createAgent(tokenA, `架构师-${PREFIX}`)
    const listB = await app.inject({
      method: 'GET',
      url: '/openbot/assets/agents',
      headers: bearer(tokenB),
    })
    expect(listB.json().agents.map((row: { id: string }) => row.id)).not.toContain(id)

    const foreignPatch = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/agents/${id}`,
      headers: bearer(tokenB),
      payload: { name: 'hijack' },
    })
    expect(foreignPatch.statusCode).toBe(404)
    expect(foreignPatch.json().error.code).toBe('AGENT_NOT_FOUND')
  })

  it('rejects a duplicate agent name for the same owner with 409', async () => {
    const name = `重复成员-${PREFIX}`
    await createAgent(tokenA, name)
    const second = await post(tokenA, '/openbot/assets/agents', { name })
    expect(second.statusCode).toBe(409)
    expect(second.json().error.code).toBe('AGENT_NAME_TAKEN')
  })
})

describe('tasks', () => {
  it('creates a task bound to a project and member, then moves it through statuses', async () => {
    const projectId = await createProject(tokenA, 'task-proj')
    const agentId = await createAgent(tokenA, `执行者-${PREFIX}`)

    const created = await post(tokenA, '/openbot/tasks', {
      title: '补 UI 自动化',
      projectId,
      assigneeAgentId: agentId,
      priority: 'high',
    })
    expect(created.statusCode).toBe(201)
    const task = created.json().task
    expect(task).toMatchObject({
      status: 'todo',
      priority: 'high',
      projectId,
      assigneeAgentId: agentId,
    })

    const doing = await app.inject({
      method: 'PATCH',
      url: `/openbot/tasks/${task.id}`,
      headers: bearer(tokenA),
      payload: { status: 'doing' },
    })
    expect(doing.statusCode).toBe(200)
    expect(doing.json().task.status).toBe('doing')

    const filtered = await app.inject({
      method: 'GET',
      url: `/openbot/tasks?status=doing&projectId=${projectId}`,
      headers: bearer(tokenA),
    })
    expect(filtered.statusCode).toBe(200)
    expect(filtered.json().tasks.map((row: { id: string }) => row.id)).toEqual([task.id])
  })

  it("rejects a task pointing at another owner's project with 404", async () => {
    const foreignProject = await createProject(tokenB, 'foreign-task-proj')
    const response = await post(tokenA, '/openbot/tasks', {
      title: '越权任务',
      projectId: foreignProject,
    })
    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('PROJECT_NOT_FOUND')
  })

  it('rejects an invalid status and an empty patch body', async () => {
    const created = await post(tokenA, '/openbot/tasks', { title: '非法状态' })
    const id = created.json().task.id

    const badStatus = await app.inject({
      method: 'PATCH',
      url: `/openbot/tasks/${id}`,
      headers: bearer(tokenA),
      payload: { status: 'cancelled' },
    })
    expect(badStatus.statusCode).toBe(400)

    const empty = await app.inject({
      method: 'PATCH',
      url: `/openbot/tasks/${id}`,
      headers: bearer(tokenA),
      payload: {},
    })
    expect(empty.statusCode).toBe(400)
  })
})

describe('resources', () => {
  it('creates a resource, filters by kind and clears its project', async () => {
    const projectId = await createProject(tokenA, 'res-proj')
    const note = await post(tokenA, '/openbot/resources', {
      name: '接口说明',
      kind: 'note',
      location: 'docs/api.md',
      projectId,
    })
    expect(note.statusCode).toBe(201)
    expect(note.json().resource).toMatchObject({ kind: 'note', projectId })

    const link = await post(tokenA, '/openbot/resources', {
      name: '设计稿',
      kind: 'link',
      location: 'https://example.com/design',
    })
    expect(link.statusCode).toBe(201)

    const notes = await app.inject({
      method: 'GET',
      url: '/openbot/resources?kind=note',
      headers: bearer(tokenA),
    })
    expect(notes.json().resources.map((row: { id: string }) => row.id)).toEqual([
      note.json().resource.id,
    ])

    const cleared = await app.inject({
      method: 'PATCH',
      url: `/openbot/resources/${note.json().resource.id}`,
      headers: bearer(tokenA),
      payload: { projectId: null },
    })
    expect(cleared.statusCode).toBe(200)
    expect(cleared.json().resource.projectId).toBeNull()
  })

  it("rejects a resource bound to another owner's project", async () => {
    const foreignProject = await createProject(tokenB, 'foreign-res-proj')
    const response = await post(tokenA, '/openbot/resources', {
      name: '越权资源',
      location: 'x',
      projectId: foreignProject,
    })
    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('PROJECT_NOT_FOUND')
  })
})
