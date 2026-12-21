/**
 * @name health.ts
 * @description 健康探针路径表；由 `biz/router.ts` 统一提供，避免公共层反向依赖业务层。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'

import { db } from '@common/database/client.js'
import { env } from '@common/libs/env.js'
import { pingRedis } from '@common/libs/redis.js'

/** 健康探针路径表；由 `biz/router.ts` 统一提供，避免公共层反向依赖业务层。 */
export interface HealthRoutePaths {
  readonly healthz: string
  readonly readyz: string
}

/**
 * 注册存活与就绪探针，供容器编排与网关健康检查使用。
 *
 * @param app Fastify 实例
 * @param paths 探针路径表，来自集中路由定义
 * @returns 无返回值；就绪探针在数据库不可用时返回 503
 */
export function registerHealthRoutes(app: FastifyInstance, paths: HealthRoutePaths): void {
  app.get(paths.healthz, async () => ({
    status: 'ok',
    service: 'colax-server',
    env: env.NODE_ENV,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  }))

  app.get(paths.readyz, async (_request, reply) => {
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
