import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import { sql } from 'drizzle-orm'
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify'

import { corsOrigins, env } from './config/env.js'
import { db } from './db/client.js'
import { AppError } from './lib/app-error.js'
import { closeRedis, pingRedis } from './lib/redis.js'
import { accountRoutes } from './modules/auth/account.routes.js'
import { authRoutes } from './modules/auth/auth.routes.js'
import { hostRoutes } from './modules/host/host.routes.js'
import { stopUserHosts } from './modules/host/host.service.js'
import { adminRoutes } from './modules/manager/admin/admin.routes.js'
import { managerRoutes } from './modules/manager/auth/auth.routes.js'
import { registerAuthGuards } from './plugins/auth.js'
import { sessionRoutes } from './modules/session/session.routes.js'

/**
 * Browser origins allowed to call the API. Per-user Harness Hosts listen on
 * ephemeral loopback ports, so local development also accepts any loopback
 * origin; production stays on the explicit allow-list.
 */
const DEV_LOOPBACK_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/

function allowedOrigins(): Array<string | RegExp> {
  return env.NODE_ENV === 'production' ? corsOrigins : [...corsOrigins, DEV_LOOPBACK_ORIGIN]
}

function loggerConfig() {
  if (env.NODE_ENV === 'test') {
    return false
  }

  if (env.NODE_ENV === 'development') {
    return {
      level: env.LOG_LEVEL,
      transport: {
        target: 'pino-pretty',
        options: { translateTime: 'SYS:standard', ignore: 'pid,hostname' },
      },
    }
  }

  return { level: env.LOG_LEVEL }
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerConfig(),
    trustProxy: env.TRUST_PROXY,
  })

  await app.register(helmet)
  await app.register(cors, { origin: allowedOrigins(), credentials: true })

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      })
    }

    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({
        error: { code: error.code ?? 'BAD_REQUEST', message: error.message },
      })
    }

    request.log.error(error)
    return reply.code(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    })
  })

  app.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      error: { code: 'NOT_FOUND', message: `Route ${request.method} ${request.url} not found` },
    })
  })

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

  registerAuthGuards(app)
  await app.register(authRoutes, { prefix: '/auth' })
  await app.register(accountRoutes)
  await app.register(sessionRoutes, { prefix: '/sessions' })
  await app.register(hostRoutes, { prefix: '/hosts' })
  await app.register(managerRoutes, { prefix: '/manager' })
  await app.register(adminRoutes, { prefix: '/manager' })

  app.addHook('onClose', async () => {
    await stopUserHosts()
    await closeRedis()
  })

  return app
}
