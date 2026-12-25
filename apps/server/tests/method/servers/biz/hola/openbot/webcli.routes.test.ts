/**
 * @name webcli.routes.test.ts
 * @description 自动化测试：/openbot/webcli 路由鉴权、状态与禁用降级。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

let app: FastifyInstance
let token: string

async function register(): Promise<string> {
  const email = `webcli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@colax.test`
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'password-123', displayName: 'webcli' },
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

describe('/openbot/webcli', () => {
  it('requires authentication', async () => {
    const response = await app.inject({ method: 'GET', url: '/openbot/webcli/status' })
    expect(response.statusCode).toBe(401)
  })

  it('returns disabled status in test/cloud deployments without touching a daemon', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/webcli/status',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().webcli).toMatchObject({
      enabled: false,
      daemonRunning: false,
      extensionConnected: false,
      port: 19825,
    })
  })

  it('returns extension install info and steps', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/webcli/install-info',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.statusCode).toBe(200)
    const webcli = response.json().webcli as {
      sourceDir: string
      installDir: string
      chromeExtensionsUrl: string
      steps: string[]
    }
    expect(webcli.sourceDir).toContain('packages/chrome-plugin/webcli/extension')
    expect(webcli.installDir).toContain('.hola/chrome-plugin/webcli/extension')
    expect(webcli.chromeExtensionsUrl).toBe('chrome://extensions')
    expect(webcli.steps.length).toBeGreaterThan(2)
  })

  it('rejects daemon start, command and install when disabled', async () => {
    const headers = { authorization: `Bearer ${token}` }
    const start = await app.inject({
      method: 'POST',
      url: '/openbot/webcli/daemon/start',
      headers,
    })
    expect(start.statusCode).toBe(503)
    expect(start.json().error.code).toBe('WEBCLI_DISABLED')

    const command = await app.inject({
      method: 'POST',
      url: '/openbot/webcli/command',
      headers,
      payload: { action: 'exec', code: 'document.title' },
    })
    expect(command.statusCode).toBe(503)
    expect(command.json().error.code).toBe('WEBCLI_DISABLED')

    const install = await app.inject({
      method: 'POST',
      url: '/openbot/webcli/install',
      headers,
    })
    expect(install.statusCode).toBe(503)
    expect(install.json().error.code).toBe('WEBCLI_DISABLED')
  })

  it('validates command payload before forwarding', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/openbot/webcli/command',
      headers: { authorization: `Bearer ${token}` },
      payload: { session: 'hola' },
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('VALIDATION_ERROR')
  })
})
