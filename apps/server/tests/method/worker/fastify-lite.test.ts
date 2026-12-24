/**
 * @name fastify-lite.test.ts
 * @description 边缘 API 路由层单元测试：静态/参数优先级、路由覆盖、鉴权 hook 与 JSON 响应。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createServer, type Server } from 'node:http'

import { afterEach, describe, expect, it } from 'vitest'

import { AppError } from '@common/libs/app-error.js'
import { EdgeApp } from '@worker/fastify-lite.js'

const servers: Server[] = []

async function startApp(app: EdgeApp): Promise<string> {
  const server = createServer((request, response) => {
    void app.handleNode(request, response)
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('server did not bind')
  return `http://127.0.0.1:${address.port}`
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections?.()
          server.close(() => resolve())
        }),
    ),
  )
})

describe('EdgeApp (fastify-lite)', () => {
  it('prefers static routes over parameter routes regardless of registration order', async () => {
    const app = new EdgeApp()
    app.get('/sessions/:id', async (request) => ({ id: request.params.id }))
    app.get('/sessions/search', async () => ({ search: true }))
    const base = await startApp(app)

    const stat = await fetch(`${base}/sessions/search`)
    expect(await stat.json()).toEqual({ search: true })
    const param = await fetch(`${base}/sessions/abc`)
    expect(await param.json()).toEqual({ id: 'abc' })
    const trailing = await fetch(`${base}/sessions/search/`)
    expect(await trailing.json()).toEqual({ search: true })
  })

  it('replaces duplicate route definitions and runs scoped preHandler hooks', async () => {
    const app = new EdgeApp()
    app.get('/ping', async () => ({ version: 1 }))
    app.get('/ping', async () => ({ version: 2 }))

    await app.register(
      async (scoped) => {
        scoped.addHook('preHandler', async (request, reply) => {
          if (request.headers.authorization !== 'Bearer ok') {
            reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'denied' } })
          }
        })
        scoped.get('/item', async () => ({ item: true }))
      },
      { prefix: '/secure' },
    )
    const base = await startApp(app)

    const ping = await fetch(`${base}/ping`)
    expect(await ping.json()).toEqual({ version: 2 })

    const denied = await fetch(`${base}/secure/item`)
    expect(denied.status).toBe(401)
    expect(await denied.json()).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'denied' },
    })

    const allowed = await fetch(`${base}/secure/item`, {
      headers: { authorization: 'Bearer ok' },
    })
    expect(allowed.status).toBe(200)
    expect(await allowed.json()).toEqual({ item: true })
  })

  it('parses JSON bodies, echoes status/headers and formats AppError envelopes', async () => {
    const app = new EdgeApp()
    app.post('/echo', async (request, reply) => {
      return reply.code(201).header('x-edge', 'ok').send({ received: request.body })
    })
    app.get('/fail', async () => {
      throw new AppError(409, 'CONFLICT', 'already exists', { id: 'x' })
    })
    const base = await startApp(app)

    const echo = await fetch(`${base}/echo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hello: 'd1' }),
    })
    expect(echo.status).toBe(201)
    expect(echo.headers.get('x-edge')).toBe('ok')
    expect(await echo.json()).toEqual({ received: { hello: 'd1' } })

    const failed = await fetch(`${base}/fail`)
    expect(failed.status).toBe(409)
    expect(await failed.json()).toEqual({
      error: { code: 'CONFLICT', message: 'already exists', details: { id: 'x' } },
    })

    const missing = await fetch(`${base}/nope`)
    expect(missing.status).toBe(404)
    expect((await missing.json()) as { error: { code: string } }).toMatchObject({
      error: { code: 'NOT_FOUND' },
    })
  })
})
