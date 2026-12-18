/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { registerAuthGuards } from './auth-guard.js'
import { accountRoutes } from './hola/auth/account.routes.js'
import { automationRoutes } from './hola/openbot/automations.routes.js'
import { authRoutes } from './hola/auth/auth.routes.js'
import { chatRoutes } from './hola/chat/chat.routes.js'
import { hostRoutes } from './hola/host/host.routes.js'
import { adminRoutes } from './manager/admin.routes.js'
import { managerRoutes } from './manager/auth.routes.js'
import { assetRoutes } from './hola/openbot/assets.routes.js'
import { projectRoutes } from './hola/openbot/projects.routes.js'
import { providerRoutes } from './hola/openbot/providers.routes.js'
import { resourceRoutes } from './hola/openbot/resources.routes.js'
import { harnessRoutes } from './hola/openbot/harness.routes.js'
import { taskRoutes } from './hola/openbot/tasks.routes.js'
import { sessionRoutes } from './hola/session/session.routes.js'

/**
 * 注册 API 服务的全部路由与全局鉴权中间件。
 *
 * @param app Fastify 实例
 * @returns 注册完成后 resolve；路由前缀与 `docs/api.md` 保持一致
 * @throws 任一插件注册失败时由 Fastify 抛出
 */
export async function registerApiRoutes(app: FastifyInstance): Promise<void> {
  registerAuthGuards(app)

  await app.register(authRoutes, { prefix: '/auth' })
  await app.register(accountRoutes)
  await app.register(sessionRoutes, { prefix: '/sessions' })
  await app.register(assetRoutes, { prefix: '/openbot/assets' })
  await app.register(projectRoutes, { prefix: '/openbot/projects' })
  await app.register(providerRoutes, { prefix: '/openbot/providers' })
  await app.register(taskRoutes, { prefix: '/openbot/tasks' })
  await app.register(automationRoutes, { prefix: '/openbot/automations' })
  await app.register(resourceRoutes, { prefix: '/openbot/resources' })
  await app.register(harnessRoutes, { prefix: '/openbot/harness' })
  await app.register(chatRoutes, { prefix: '/openbot/chat' })
  await app.register(hostRoutes, { prefix: '/hosts' })
  await app.register(managerRoutes, { prefix: '/manager' })
  await app.register(adminRoutes, { prefix: '/manager' })
}
