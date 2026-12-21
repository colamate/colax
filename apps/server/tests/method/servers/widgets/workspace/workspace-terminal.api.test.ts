/**
 * @name workspace-terminal.api.test.ts
 * @description 自动化测试：工作区终端接口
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

const PREFIX = `v048-terminal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
      email: `${PREFIX}-${tag}@colax.regress.v048.test`,
      password: 'password-123',
      displayName: `终端回归 ${tag}`,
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
    payload: { title: '终端回归会话' },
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

describe('工作区终端接口', () => {
  it('未登录 401、参数错误 400、空命令 400、他人会话 404', async () => {
    const anonymous = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      payload: { command: 'pwd' },
    })
    expect(anonymous.statusCode).toBe(401)
    const empty = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: '   ' },
    })
    expect(empty.statusCode).toBe(400)
    const invalidTimeout = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: 'pwd', timeoutMs: 10 },
    })
    expect(invalidTimeout.statusCode).toBe(400)
    const other = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(otherToken),
      payload: { command: 'pwd' },
    })
    expect(other.statusCode).toBe(404)
  })

  it('执行命令返回输出、退出码、耗时与工作目录', async () => {
    const ok = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: 'printf terminal-ok; printf terminal-err >&2' },
    })
    expect(ok.statusCode).toBe(200)
    const result = ok.json() as {
      stdout: string
      stderr: string
      exitCode: number | null
      timedOut: boolean
      truncated: boolean
      cwd: string
      durationMs: number
    }
    expect(result.stdout).toBe('terminal-ok')
    expect(result.stderr).toBe('terminal-err')
    expect(result.exitCode).toBe(0)
    expect(result.timedOut).toBe(false)
    expect(result.truncated).toBe(false)
    expect(result.cwd).toBe('.')
    expect(result.durationMs).toBeGreaterThanOrEqual(0)

    const failed = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: 'exit 3' },
    })
    expect(failed.statusCode).toBe(200)
    expect(failed.json().exitCode).toBe(3)
  })

  it('拒绝工作区外的工作目录，并在超时后返回 timedOut', async () => {
    const outside = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: 'pwd', cwd: '../..' },
    })
    expect(outside.statusCode).toBe(403)

    const missing = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: 'pwd', cwd: 'not-exists-dir' },
    })
    expect(missing.statusCode).toBe(404)

    const timedOut = await app.inject({
      method: 'POST',
      url: `/sessions/${sessionId}/workspace/terminal`,
      headers: bearer(),
      payload: { command: 'sleep 0.6', timeoutMs: 100 },
    })
    expect(timedOut.statusCode).toBe(200)
    expect(timedOut.json().timedOut).toBe(true)
  })
})
