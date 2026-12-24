/**
 * @name index.ts
 * @description Cloudflare API Worker 入口：在 Workerd 中运行 Hola 业务路由并直连 D1。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createServer } from 'node:http'

import { handleAsNodeRequest } from 'cloudflare:node'
import type { FastifyInstance } from 'fastify'

import { registerHealthRoutes } from '@common/router/health.js'
import { API_ROUTES } from '@biz/router.js'
import { registerApiRoutes } from '@biz/routes.js'
import { edgeChatRoutes } from '@worker/edge-chat.js'
import { EdgeApp } from '@worker/fastify-lite.js'
import type { D1DatabaseLike } from '@worker/d1-client.js'

interface WorkerEnv {
  DB: D1DatabaseLike
  [key: string]: unknown
}

let appPromise: Promise<EdgeApp> | undefined

async function createEdgeApp(): Promise<EdgeApp> {
  const app = new EdgeApp()
  registerHealthRoutes(app as unknown as FastifyInstance, API_ROUTES.health.path)
  await registerApiRoutes(app as unknown as FastifyInstance)
  await app.register(edgeChatRoutes, { prefix: API_ROUTES.chat.prefix })
  return app
}

function getApp(): Promise<EdgeApp> {
  if (appPromise === undefined) {
    appPromise = createEdgeApp().catch((error: unknown) => {
      appPromise = undefined
      throw error
    })
  }
  return appPromise
}

const server = createServer((request, response) => {
  void getApp()
    .then((app) => app.handleNode(request, response))
    .catch((error: unknown) => {
      console.error('[edge-api] handler failed', error)
      if (!response.headersSent) {
        response.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
      }
      if (!response.writableEnded) {
        response.end(
          JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } }),
        )
      }
    })
})
server.listen(8080, '127.0.0.1')

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    globalThis.colaxD1Binding = env.DB
    await getApp()
    return handleAsNodeRequest(8080, request)
  },
}
