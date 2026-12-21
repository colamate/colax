/**
 * @name app.ts
 * @description Browser origins allowed to call the API. Per-user Harness Hosts listen on
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify'

import { corsOrigins, env } from '../common/libs/env.js'
import { registerApiRoutes } from './routes.js'
import { API_ROUTES } from './router.js'
import { startChatRuntimeSweeper, stopChatRuntimes } from '../widgets/chat/chat.service.js'
import {
  startAutomationSweeper,
  stopAutomationSweeper,
} from '../widgets/openbot/automations/automations.service.js'
import { stopUserHosts } from '../widgets/host/host.service.js'
import { AppError } from '../common/libs/app-error.js'
import { registerHealthRoutes } from '../common/router/health.js'
import { closeRedis } from '../common/libs/redis.js'

/**
 * Browser origins allowed to call the API. Per-user Harness Hosts listen on
 * ephemeral loopback ports, so local development also accepts any loopback
 * origin; production stays on the explicit allow-list.
 */
const DEV_LOOPBACK_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/

/**
 * Tauri WebView 的固定来源：macOS/Linux 为 `tauri://localhost`，
 * Windows 为 `http(s)://tauri.localhost`。普通网页无法伪造 Origin，
 * 因此无条件放行不会扩大浏览器的攻击面，桌面端也能直连生产 Server。
 */
const TAURI_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']

function allowedOrigins(): Array<string | RegExp> {
  return env.NODE_ENV === 'production'
    ? [...corsOrigins, ...TAURI_ORIGINS]
    : [...corsOrigins, ...TAURI_ORIGINS, DEV_LOOPBACK_ORIGIN]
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
  await app.register(cors, {
    origin: allowedOrigins(),
    credentials: true,
    // @fastify/cors defaults to GET/HEAD/POST only, which blocks every PATCH
    // from the manager and Hola origins before the request reaches a route.
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })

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

  registerHealthRoutes(app, API_ROUTES.health.path)

  await registerApiRoutes(app)

  const stopChatSweeper = startChatRuntimeSweeper()
  startAutomationSweeper()

  app.addHook('onClose', async () => {
    stopAutomationSweeper()
    stopChatSweeper()
    stopChatRuntimes()
    await stopUserHosts()
    await closeRedis()
  })

  return app
}
