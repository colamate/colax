/**
 * @name cloud-workspace.routes.test.ts
 * @description 自动化测试：云端个人目录、新建工作目录、用户隔离、项目/会话目录校验与能力降级。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, eq, inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@common/database/client.js'
import { holaWorkspaces, users } from '@common/database/schema.js'
import { env } from '@common/libs/env.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const PREFIX = `cloud-ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const ORIGINAL_DRIVER = env.STORAGE_DRIVER

let app: FastifyInstance
let tokenA = ''
let tokenB = ''
let userIdA = ''
let userIdB = ''
const ownerIds: string[] = []

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function register(suffix: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${suffix}@colax.cloud-ws.test`,
      password: 'password-123',
      displayName: `云端目录 ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

async function withCloud<T>(task: () => Promise<T>): Promise<T> {
  env.STORAGE_DRIVER = 'd1'
  try {
    return await task()
  } finally {
    env.STORAGE_DRIVER = ORIGINAL_DRIVER
  }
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
  ownerIds.push(userIdA, userIdB)
})

afterAll(async () => {
  env.STORAGE_DRIVER = ORIGINAL_DRIVER
  if (ownerIds.length > 0) {
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('云端个人目录与新建工作目录', () => {
  it('自动创建个人根目录，可新建/浏览子目录且拒绝非法名称与重复目录', async () => {
    await withCloud(async () => {
      const personalA = `/workspaces/${userIdA}`
      const root = await app.inject({
        method: 'GET',
        url: '/openbot/fs/directories',
        headers: bearer(tokenA),
      })
      expect(root.statusCode).toBe(200)
      expect(root.json()).toMatchObject({ path: personalA, home: personalA, parent: null })

      const created = await app.inject({
        method: 'POST',
        url: '/openbot/fs/directories',
        headers: bearer(tokenA),
        payload: { name: 'docs' },
      })
      expect(created.statusCode).toBe(201)
      expect(created.json().directory).toEqual({
        name: 'docs',
        path: `${personalA}/docs`,
      })

      const duplicate = await app.inject({
        method: 'POST',
        url: '/openbot/fs/directories',
        headers: bearer(tokenA),
        payload: { name: 'docs' },
      })
      expect(duplicate.statusCode).toBe(409)
      expect(duplicate.json().error.code).toBe('WORKSPACE_PATH_TAKEN')

      const invalid = await app.inject({
        method: 'POST',
        url: '/openbot/fs/directories',
        headers: bearer(tokenA),
        payload: { name: '../escape' },
      })
      expect(invalid.statusCode).toBe(400)
      expect(invalid.json().error.code).toBe('WORKSPACE_NAME_INVALID')

      const listing = await app.inject({
        method: 'GET',
        url: `/openbot/fs/directories?path=${encodeURIComponent(`${personalA}/docs`)}`,
        headers: bearer(tokenA),
      })
      expect(listing.statusCode).toBe(200)
      expect(listing.json()).toMatchObject({
        path: `${personalA}/docs`,
        parent: personalA,
        directories: [],
      })

      const missing = await app.inject({
        method: 'GET',
        url: `/openbot/fs/directories?path=${encodeURIComponent(`${personalA}/missing`)}`,
        headers: bearer(tokenA),
      })
      expect(missing.statusCode).toBe(404)
      expect(missing.json().error.code).toBe('FS_DIRECTORY_NOT_FOUND')
    })
  })

  it('不同用户的个人目录互相隔离，越界与穿越路径返回 403', async () => {
    await withCloud(async () => {
      const personalA = `/workspaces/${userIdA}`
      const personalB = `/workspaces/${userIdB}`
      const createdB = await app.inject({
        method: 'POST',
        url: '/openbot/fs/directories',
        headers: bearer(tokenB),
        payload: { name: 'docs' },
      })
      expect(createdB.statusCode).toBe(201)

      const listB = await app.inject({
        method: 'GET',
        url: '/openbot/fs/directories',
        headers: bearer(tokenB),
      })
      expect(listB.json().path).toBe(personalB)
      const pathsB = (listB.json().directories as Array<{ path: string }>).map((item) => item.path)
      expect(pathsB).toEqual([`${personalB}/docs`])
      expect(pathsB).not.toContain(`${personalA}/docs`)

      const crossRead = await app.inject({
        method: 'GET',
        url: `/openbot/fs/directories?path=${encodeURIComponent(`${personalA}/docs`)}`,
        headers: bearer(tokenB),
      })
      expect(crossRead.statusCode).toBe(403)
      expect(crossRead.json().error.code).toBe('WORKSPACE_PATH_OUTSIDE_PERSONAL')

      const crossCreate = await app.inject({
        method: 'POST',
        url: '/openbot/fs/directories',
        headers: bearer(tokenB),
        payload: { parentPath: personalA, name: 'hack' },
      })
      expect(crossCreate.statusCode).toBe(403)

      const traverse = await app.inject({
        method: 'GET',
        url: `/openbot/fs/directories?path=${encodeURIComponent(`${personalB}/../${userIdA}`)}`,
        headers: bearer(tokenB),
      })
      expect(traverse.statusCode).toBe(403)
    })
  })

  it('项目路径必须位于个人目录内且已存在', async () => {
    await withCloud(async () => {
      const personalA = `/workspaces/${userIdA}`
      const ok = await app.inject({
        method: 'POST',
        url: '/openbot/projects',
        headers: bearer(tokenA),
        payload: { name: '云端项目', path: `${personalA}/docs` },
      })
      expect(ok.statusCode).toBe(201)
      expect(ok.json().project.path).toBe(`${personalA}/docs`)

      const outside = await app.inject({
        method: 'POST',
        url: '/openbot/projects',
        headers: bearer(tokenA),
        payload: { name: '越界项目', path: '/tmp/outside-project' },
      })
      expect(outside.statusCode).toBe(403)
      expect(outside.json().error.code).toBe('WORKSPACE_PATH_OUTSIDE_PERSONAL')

      const missing = await app.inject({
        method: 'POST',
        url: '/openbot/projects',
        headers: bearer(tokenA),
        payload: { name: '不存在目录', path: `${personalA}/ghost` },
      })
      expect(missing.statusCode).toBe(404)
      expect(missing.json().error.code).toBe('WORKSPACE_DIRECTORY_NOT_FOUND')

      const cross = await app.inject({
        method: 'POST',
        url: '/openbot/projects',
        headers: bearer(tokenB),
        payload: { name: '他人目录', path: `${personalA}/docs` },
      })
      expect(cross.statusCode).toBe(403)
    })
  })

  it('会话默认目录落个人目录并登记目录表，显式目录需校验，删除会话只清理专属目录', async () => {
    await withCloud(async () => {
      const personalA = `/workspaces/${userIdA}`
      const created = await app.inject({
        method: 'POST',
        url: '/sessions',
        headers: bearer(tokenA),
        payload: { title: '云端默认目录会话' },
      })
      expect(created.statusCode).toBe(201)
      const session = created.json().session as { id: string; workspaceDir: string }
      expect(session.workspaceDir).toBe(`${personalA}/${session.id}`)

      const rows = await db
        .select({ kind: holaWorkspaces.kind })
        .from(holaWorkspaces)
        .where(
          and(eq(holaWorkspaces.ownerId, userIdA), eq(holaWorkspaces.path, session.workspaceDir)),
        )
      expect(rows.map((row) => row.kind)).toEqual(['session'])

      const explicit = await app.inject({
        method: 'POST',
        url: '/sessions',
        headers: bearer(tokenA),
        payload: { title: '云端显式目录会话', workspaceDir: `${personalA}/docs` },
      })
      expect(explicit.statusCode).toBe(201)
      expect(explicit.json().session.workspaceDir).toBe(`${personalA}/docs`)

      const outside = await app.inject({
        method: 'POST',
        url: '/sessions',
        headers: bearer(tokenA),
        payload: { title: '越界目录', workspaceDir: '/tmp/not-allowed' },
      })
      expect(outside.statusCode).toBe(403)
      expect(outside.json().error.code).toBe('WORKSPACE_PATH_OUTSIDE_PERSONAL')

      const missing = await app.inject({
        method: 'POST',
        url: '/sessions',
        headers: bearer(tokenA),
        payload: { title: '不存在目录', workspaceDir: `${personalA}/ghost` },
      })
      expect(missing.statusCode).toBe(404)

      const fileList = await app.inject({
        method: 'GET',
        url: `/sessions/${session.id}/workspace`,
        headers: bearer(tokenA),
      })
      expect(fileList.statusCode).toBe(400)
      expect(fileList.json().error.code).toBe('WORKSPACE_CLOUD_UNSUPPORTED')

      const terminal = await app.inject({
        method: 'POST',
        url: `/sessions/${session.id}/workspace/terminal`,
        headers: bearer(tokenA),
        payload: { command: 'ls' },
      })
      expect(terminal.statusCode).toBe(400)
      expect(terminal.json().error.code).toBe('WORKSPACE_CLOUD_UNSUPPORTED')

      const removed = await app.inject({
        method: 'DELETE',
        url: `/sessions/${session.id}`,
        headers: bearer(tokenA),
      })
      expect(removed.statusCode).toBe(204)
      const remainingSessionDir = await db
        .select({ id: holaWorkspaces.id })
        .from(holaWorkspaces)
        .where(
          and(eq(holaWorkspaces.ownerId, userIdA), eq(holaWorkspaces.path, session.workspaceDir)),
        )
      expect(remainingSessionDir).toHaveLength(0)
      const docsDir = await db
        .select({ id: holaWorkspaces.id })
        .from(holaWorkspaces)
        .where(
          and(eq(holaWorkspaces.ownerId, userIdA), eq(holaWorkspaces.path, `${personalA}/docs`)),
        )
      expect(docsDir).toHaveLength(1)
    })
  })
})
