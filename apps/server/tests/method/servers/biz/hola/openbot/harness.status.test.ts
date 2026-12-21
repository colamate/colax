/**
 * @name harness.status.test.ts
 * @description 自动化测试：GET /openbot/harness/status
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * P1 只读聚合回归：本地资产计数一定成功，Host 探针只降级。
 *
 * 测试态 `DSH_LAUNCHER=disabled`，不断言在线，只断言结构稳定，
 * 避免 CI 拉起真实 Host。
 */
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  buildTestApp,
  closeTestDatabase,
  prepareDatabase,
} from '../../../../../support/database.js'

let app: FastifyInstance
let token: string

async function register(): Promise<string> {
  const email = `harness-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@colax.test`
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'password-123', displayName: 'harness' },
  })
  expect(response.statusCode).toBe(201)
  return response.json().tokens.accessToken as string
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  token = await register()
})

afterAll(async () => {
  await app.close()
  await closeTestDatabase()
})

describe('GET /openbot/harness/status', () => {
  it('返回资产计数与能力面声明', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/harness/status',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.statusCode).toBe(200)
    const harness = response.json().harness as {
      assets: Record<string, number>
      capabilities: Array<{ seam: string; status: string }>
      degraded: boolean
    }
    for (const key of ['skills', 'mcpServers', 'agents', 'projects', 'tasks', 'resources']) {
      expect(typeof harness.assets[key]).toBe('number')
    }
    expect(harness.capabilities.length).toBeGreaterThan(5)
    expect(typeof harness.degraded).toBe('boolean')
  })

  it('未登录返回 401', async () => {
    const response = await app.inject({ method: 'GET', url: '/openbot/harness/status' })
    expect(response.statusCode).toBe(401)
  })
})
