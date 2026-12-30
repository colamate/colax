/**
 * @name fs.routes.test.ts
 * @description 自动化测试：GET /openbot/fs/directories
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdir, mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { users } from '@common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const PREFIX = `fs-api-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token = ''
let root = ''
const ownerIds: string[] = []

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  root = await mkdtemp(join(tmpdir(), 'colax-fs-api-'))
  await mkdir(join(root, 'workspace'))
  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}@colax.fs.test`,
      password: 'password-123',
      displayName: '目录选择回归',
    },
  })
  expect(registered.statusCode).toBe(201)
  const body = registered.json()
  ownerIds.push(body.user.id)
  token = body.tokens.accessToken
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await rm(root, { recursive: true, force: true })
  await app.close()
  await closeTestDatabase()
})

describe('GET /openbot/fs/directories', () => {
  it('未登录返回 401', async () => {
    const response = await app.inject({ method: 'GET', url: '/openbot/fs/directories' })
    expect(response.statusCode).toBe(401)
  })

  it('登录后列举指定目录的子目录', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/openbot/fs/directories?path=${encodeURIComponent(root)}`,
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as {
      path: string
      parent: string | null
      home: string
      directories: Array<{ name: string; path: string }>
    }
    expect(body.path).toBe(await realpath(root))
    expect(body.directories.map((entry) => entry.name)).toContain('workspace')
    expect(body.parent).toEqual(expect.any(String))
    expect(body.home).toEqual(expect.any(String))
  })

  it('登录后可在指定目录下新建子目录，并拒绝重复或非法名称', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/openbot/fs/directories',
      headers: { authorization: `Bearer ${token}` },
      payload: { parentPath: root, name: 'new-folder' },
    })
    expect(created.statusCode).toBe(201)
    expect(created.json().directory).toEqual({
      name: 'new-folder',
      path: join(await realpath(root), 'new-folder'),
    })
    expect((await stat(join(root, 'new-folder'))).isDirectory()).toBe(true)

    const duplicate = await app.inject({
      method: 'POST',
      url: '/openbot/fs/directories',
      headers: { authorization: `Bearer ${token}` },
      payload: { parentPath: root, name: 'new-folder' },
    })
    expect(duplicate.statusCode).toBe(409)
    expect(duplicate.json().error.code).toBe('WORKSPACE_PATH_TAKEN')

    const invalid = await app.inject({
      method: 'POST',
      url: '/openbot/fs/directories',
      headers: { authorization: `Bearer ${token}` },
      payload: { parentPath: root, name: 'a/b' },
    })
    expect(invalid.statusCode).toBe(400)
    expect(invalid.json().error.code).toBe('WORKSPACE_NAME_INVALID')
  })
})
