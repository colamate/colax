/**
 * @name projects.routes.test.ts
 * @description 自动化测试：GET/POST /openbot/projects
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../../src/servers/common/database/client.js'
import { openbotProjects, users } from '../../../../../../src/servers/common/database/schema.js'
import {
  buildTestApp,
  closeTestDatabase,
  prepareDatabase,
} from '../../../../../support/database.js'

const PREFIX = `openbot-api-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
      displayName: `OpenBot API ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

function createPayload(label: string, overrides: Record<string, unknown> = {}) {
  return { name: `项目 ${label}`, path: `/tmp/${PREFIX}/${label}`, ...overrides }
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
    await db.delete(openbotProjects).where(inArray(openbotProjects.ownerId, createdUserIds))
    await db.delete(users).where(inArray(users.id, createdUserIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('GET/POST /openbot/projects', () => {
  it('rejects anonymous access with 401', async () => {
    const response = await app.inject({ method: 'GET', url: '/openbot/projects' })
    expect(response.statusCode).toBe(401)
  })

  it('creates a project and lists it back for its owner', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenA),
      payload: createPayload('list'),
    })
    expect(created.statusCode).toBe(201)
    const project = created.json().project
    expect(project).toMatchObject({ name: '项目 list', status: 'active' })

    const list = await app.inject({
      method: 'GET',
      url: '/openbot/projects',
      headers: bearer(tokenA),
    })
    expect(list.statusCode).toBe(200)
    expect(list.json().projects.map((row: { id: string }) => row.id)).toContain(project.id)
  })

  it('keeps each owner projects invisible to the other owner', async () => {
    const mine = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenA),
      payload: createPayload('private-a'),
    })
    const theirs = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenB),
      payload: createPayload('private-b'),
    })

    const listA = await app.inject({
      method: 'GET',
      url: '/openbot/projects',
      headers: bearer(tokenA),
    })
    const ids = listA.json().projects.map((row: { id: string }) => row.id)
    expect(ids).toContain(mine.json().project.id)
    expect(ids).not.toContain(theirs.json().project.id)
  })

  it('rejects relative paths and blank names with 400', async () => {
    for (const payload of [
      { name: '相对路径', path: 'relative/dir' },
      { name: '   ', path: `/tmp/${PREFIX}/blank` },
      { path: `/tmp/${PREFIX}/no-name` },
    ]) {
      const response = await app.inject({
        method: 'POST',
        url: '/openbot/projects',
        headers: bearer(tokenA),
        payload,
      })
      expect(response.statusCode).toBe(400)
    }
  })

  it('rejects the same directory twice for one owner with 409 PROJECT_PATH_TAKEN', async () => {
    const payload = createPayload('dup-api')
    const first = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenA),
      payload,
    })
    expect(first.statusCode).toBe(201)

    const second = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenA),
      payload,
    })
    expect(second.statusCode).toBe(409)
    expect(second.json().error.code).toBe('PROJECT_PATH_TAKEN')
  })

  it('lets two owners register the same directory', async () => {
    const path = `/tmp/${PREFIX}/shared-dir`
    const a = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenA),
      payload: { name: '共享 A', path },
    })
    const b = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenB),
      payload: { name: '共享 B', path },
    })
    expect(a.statusCode).toBe(201)
    expect(b.statusCode).toBe(201)
  })
})

describe('PATCH/DELETE /openbot/projects/:id', () => {
  async function createOwned(label: string): Promise<string> {
    const response = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenA),
      payload: createPayload(label),
    })
    expect(response.statusCode).toBe(201)
    return response.json().project.id
  }

  it('patches name and status, then archives without dropping the path', async () => {
    const id = await createOwned('patch')
    const response = await app.inject({
      method: 'PATCH',
      url: `/openbot/projects/${id}`,
      headers: bearer(tokenA),
      payload: { name: '改名后', status: 'archived' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().project).toMatchObject({
      id,
      name: '改名后',
      status: 'archived',
      path: `/tmp/${PREFIX}/patch`,
    })
  })

  it('rejects an empty patch body and a non-uuid id', async () => {
    const id = await createOwned('patch-invalid')
    const empty = await app.inject({
      method: 'PATCH',
      url: `/openbot/projects/${id}`,
      headers: bearer(tokenA),
      payload: {},
    })
    expect(empty.statusCode).toBe(400)

    const badId = await app.inject({
      method: 'PATCH',
      url: '/openbot/projects/not-a-uuid',
      headers: bearer(tokenA),
      payload: { name: 'x' },
    })
    expect(badId.statusCode).toBe(400)
  })

  it('returns 404 for another owner project on patch and delete', async () => {
    const foreign = await app.inject({
      method: 'POST',
      url: '/openbot/projects',
      headers: bearer(tokenB),
      payload: createPayload('foreign-api'),
    })
    const foreignId = foreign.json().project.id

    const patch = await app.inject({
      method: 'PATCH',
      url: `/openbot/projects/${foreignId}`,
      headers: bearer(tokenA),
      payload: { name: 'hijack' },
    })
    expect(patch.statusCode).toBe(404)
    expect(patch.json().error.code).toBe('PROJECT_NOT_FOUND')

    const remove = await app.inject({
      method: 'DELETE',
      url: `/openbot/projects/${foreignId}`,
      headers: bearer(tokenA),
    })
    expect(remove.statusCode).toBe(404)
  })

  it('deletes with 204 and answers 404 on the second delete', async () => {
    const id = await createOwned('delete')
    const first = await app.inject({
      method: 'DELETE',
      url: `/openbot/projects/${id}`,
      headers: bearer(tokenA),
    })
    expect(first.statusCode).toBe(204)

    const second = await app.inject({
      method: 'DELETE',
      url: `/openbot/projects/${id}`,
      headers: bearer(tokenA),
    })
    expect(second.statusCode).toBe(404)
  })
})
