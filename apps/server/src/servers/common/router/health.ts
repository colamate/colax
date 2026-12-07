/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'

import { db } from '../database/client.js'
import { env } from '../libs/env.js'
import { pingRedis } from '../libs/redis.js'

/**
 * 注册存活与就绪探针，供容器编排与网关健康检查使用。
 *
 * @param app Fastify 实例
 * @returns 无返回值；`/readyz` 在数据库不可用时返回 503
 */
export function registerHealthRoutes(app: FastifyInstance): void {
  app.get('/healthz', async () => ({
    status: 'ok',
    service: 'colax-server',
    env: env.NODE_ENV,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  }))

  app.get('/readyz', async (_request, reply) => {
    const database = await db
      .execute(sql`SELECT 1`)
      .then(() => true)
      .catch(() => false)
    const cache = await pingRedis()

    const status = database ? (cache ? 'ready' : 'degraded') : 'unavailable'

    return reply.code(database ? 200 : 503).send({
      status,
      checks: { database, cache },
      timestamp: new Date().toISOString(),
    })
  })
}
