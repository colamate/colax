/**
 * @name providers.probe.test.ts
 * @description 自动化测试：GET /openbot/providers/kinds
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 供应商类型元数据与连通性测试接口回归。
 *
 * 探测用例只打回环不可达地址，不依赖外网；密钥只进不出，
 * 断言响应体里不出现密钥明文。
 */
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  buildTestApp,
  closeTestDatabase,
  prepareDatabase,
} from '../../../../../support/database.js'

const PREFIX = `probe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string

function bearer(): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const email = `${PREFIX}@colax.test`
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'password-123', displayName: '探针' },
  })
  expect(response.statusCode).toBe(201)
  token = response.json().tokens.accessToken as string
})

afterAll(async () => {
  await app.close()
  await closeTestDatabase()
})

describe('GET /openbot/providers/kinds', () => {
  it('返回四种类型及其接线协议', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/providers/kinds',
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const kinds = response.json().kinds as Array<{ kind: string; wire: string }>
    expect(kinds.map((item) => item.kind)).toEqual(['openai', 'anthropic', 'deepseek', 'custom'])
    expect(kinds.find((item) => item.kind === 'anthropic')?.wire).toBe('anthropic-messages')
    expect(kinds.find((item) => item.kind === 'custom')?.wire).toBe('openai-completions')
  })

  it('未登录返回 401', async () => {
    expect((await app.inject({ method: 'GET', url: '/openbot/providers/kinds' })).statusCode).toBe(
      401,
    )
  })
})

describe('GET /openbot/providers/vendors', () => {
  it('返回厂商目录：接线、端点与模型上下文', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/providers/vendors',
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const vendors = response.json().vendors as Array<{
      id: string
      kind: string
      baseURL: string | null
      models: Array<{ id: string; contextWindow: number | null }>
    }>
    const ids = vendors.map((item) => item.id)
    for (const expected of ['openai', 'anthropic', 'deepseek', 'moonshotai', 'custom']) {
      expect(ids).toContain(expected)
    }
    const moonshot = vendors.find((item) => item.id === 'moonshotai')
    expect(moonshot?.baseURL).toBe('https://api.moonshot.cn/v1')
    expect(moonshot?.models.find((model) => model.id === 'kimi-k2.6')?.contextWindow).toBe(262144)
  })

  it('未登录返回 401', async () => {
    expect(
      (await app.inject({ method: 'GET', url: '/openbot/providers/vendors' })).statusCode,
    ).toBe(401)
  })
})

describe('POST /openbot/providers/test', () => {
  it('不可达地址返回 reachable:false 而不是 500', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/openbot/providers/test',
      headers: bearer(),
      payload: { kind: 'custom', baseUrl: 'http://127.0.0.1:9/v1', apiKey: 'secret-key' },
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as { reachable: boolean; models: string[]; error?: string }
    expect(body.reachable).toBe(false)
    expect(body.models).toEqual([])
    expect(typeof body.error).toBe('string')
    expect(JSON.stringify(body)).not.toContain('secret-key')
  })

  it('缺地址报 400 而不是静默探测', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/openbot/providers/test',
      headers: bearer(),
      payload: {},
    })
    expect(response.statusCode).toBe(400)
  })

  it('可用已存供应商免填密钥测试，且不回传密钥', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/openbot/providers',
      headers: bearer(),
      payload: {
        kind: 'custom',
        label: '探针供应商',
        baseUrl: 'http://127.0.0.1:9/v1',
        apiKey: 'stored-secret',
      },
    })
    expect(created.statusCode).toBe(201)
    const id = created.json().provider.id as string

    const response = await app.inject({
      method: 'POST',
      url: '/openbot/providers/test',
      headers: bearer(),
      payload: { providerId: id },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().reachable).toBe(false)
    expect(JSON.stringify(response.json())).not.toContain('stored-secret')
  })

  it('未登录返回 401', async () => {
    expect(
      (await app.inject({ method: 'POST', url: '/openbot/providers/test', payload: {} }))
        .statusCode,
    ).toBe(401)
  })
})
