/**
 * @name openbot.test.ts
 * @description 自动化测试：OpenBot assets, projects, tasks and resources
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../../src/servers/common/database/client.js'
import { users } from '../../../../../../src/servers/common/database/schema.js'
import {
  buildTestApp,
  closeTestDatabase,
  prepareDatabase,
} from '../../../../../support/database.js'

const TEST_EMAIL_DOMAIN = '@colax.openbot.test'
let app: FastifyInstance

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${TEST_EMAIL_DOMAIN}`
}

async function register(prefix: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email: uniqueEmail(prefix), password: 'password-123', displayName: prefix },
  })
  expect(response.statusCode).toBe(201)
  return response.json().tokens.accessToken as string
}

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${TEST_EMAIL_DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('OpenBot assets, projects, tasks and resources', () => {
  it('keeps every asset scoped to its owner and rejects duplicate names', async () => {
    const alice = await register('ob-alice')
    const bob = await register('ob-bob')

    const skill = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills',
      headers: bearer(alice),
      payload: { name: 'daily-report', source: 'local', config: { path: 'skills/report' } },
    })
    expect(skill.statusCode).toBe(201)
    const skillId = skill.json().skill.id as string

    const duplicate = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills',
      headers: bearer(alice),
      payload: { name: 'daily-report' },
    })
    expect(duplicate.statusCode).toBe(409)

    const mcp = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers',
      headers: bearer(alice),
      payload: {
        name: 'filesystem',
        transport: 'stdio',
        config: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem'] },
      },
    })
    expect(mcp.statusCode).toBe(201)

    const agent = await app.inject({
      method: 'POST',
      url: '/openbot/assets/agents',
      headers: bearer(alice),
      payload: { name: 'reviewer', description: '代码评审', config: { preset: 'review' } },
    })
    expect(agent.statusCode).toBe(201)
    const agentId = agent.json().agent.id as string

    const aliceSkills = await app.inject({
      method: 'GET',
      url: '/openbot/assets/skills',
      headers: bearer(alice),
    })
    expect(aliceSkills.json().skills).toHaveLength(1)

    const bobSkills = await app.inject({
      method: 'GET',
      url: '/openbot/assets/skills',
      headers: bearer(bob),
    })
    expect(bobSkills.json().skills).toHaveLength(0)

    const bobPatch = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/skills/${skillId}`,
      headers: bearer(bob),
      payload: { enabled: false },
    })
    expect(bobPatch.statusCode).toBe(404)

    const project = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(alice),
      payload: { name: 'Colax', path: '/tmp/colax-openbot-test' },
    })
    expect(project.statusCode).toBe(201)
    const projectId = project.json().project.id as string

    const samePath = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(alice),
      payload: { name: 'Duplicate', path: '/tmp/colax-openbot-test' },
    })
    expect(samePath.statusCode).toBe(409)

    const task = await app.inject({
      method: 'POST',
      url: '/openbot/tasks',
      headers: bearer(alice),
      payload: {
        title: '补齐资产页',
        projectId,
        assigneeAgentId: agentId,
        priority: 'high',
      },
    })
    expect(task.statusCode).toBe(201)
    const taskId = task.json().task.id as string

    const moved = await app.inject({
      method: 'PATCH',
      url: `/openbot/tasks/${taskId}`,
      headers: bearer(alice),
      payload: { status: 'doing' },
    })
    expect(moved.json().task.status).toBe('doing')

    const resource = await app.inject({
      method: 'POST',
      url: '/openbot/resources',
      headers: bearer(alice),
      payload: {
        name: '设计稿',
        kind: 'link',
        location: 'https://example.com/design',
        projectId,
      },
    })
    expect(resource.statusCode).toBe(201)

    const crossUserTask = await app.inject({
      method: 'POST',
      url: '/openbot/tasks',
      headers: bearer(bob),
      payload: { title: 'steal', projectId },
    })
    expect(crossUserTask.statusCode).toBe(404)
  })

  it('stores session directory, members and attachments and returns them on detail', async () => {
    const alice = await register('ob-session-alice')
    const bob = await register('ob-session-bob')

    const project = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(alice),
      payload: { name: 'Hola', path: '/tmp/hola-openbot-test' },
    })
    const projectId = project.json().project.id as string

    const agent = await app.inject({
      method: 'POST',
      url: '/openbot/assets/agents',
      headers: bearer(alice),
      payload: { name: 'planner', config: { preset: 'standard' } },
    })
    const agentId = agent.json().agent.id as string

    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(alice),
      payload: {
        title: 'OpenBot 会话',
        projectId,
        workspaceDir: '/tmp/hola-openbot-test',
        agentIds: [agentId],
        attachments: [
          { name: 'brief.md', path: '/tmp/hola-openbot-test/brief.md', kind: 'file', size: 128 },
          { name: '参考图', path: '/tmp/hola-openbot-test/ref.png', kind: 'image' },
        ],
      },
    })
    expect(created.statusCode).toBe(201)
    const session = created.json().session
    expect(session.workspaceDir).toBe('/tmp/hola-openbot-test')
    expect(session.agentIds).toEqual([agentId])
    expect(session.attachments).toHaveLength(2)

    const detail = await app.inject({
      method: 'GET',
      url: `/sessions/${session.id}`,
      headers: bearer(alice),
    })
    expect(detail.json().session.attachments[0].name).toBe('brief.md')

    const updated = await app.inject({
      method: 'PATCH',
      url: `/sessions/${session.id}`,
      headers: bearer(alice),
      payload: {
        workspaceDir: '/tmp/hola-openbot-test/packages',
        agentIds: [],
        attachments: [],
      },
    })
    expect(updated.json().session.agentIds).toEqual([])
    expect(updated.json().session.attachments).toEqual([])
    expect(updated.json().session.workspaceDir).toBe('/tmp/hola-openbot-test/packages')

    const foreign = await app.inject({
      method: 'GET',
      url: `/sessions/${session.id}`,
      headers: bearer(bob),
    })
    expect(foreign.statusCode).toBe(404)

    const relativePath = await app.inject({
      method: 'PATCH',
      url: `/sessions/${session.id}`,
      headers: bearer(alice),
      payload: { workspaceDir: 'relative/dir' },
    })
    expect(relativePath.statusCode).toBe(400)
  })
})
