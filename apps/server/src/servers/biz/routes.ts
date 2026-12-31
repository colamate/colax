/**
 * @name routes.ts
 * @description 注册 API 服务的全部路由与全局鉴权中间件。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { registerAuthGuards } from '@biz/auth-guard.js'
import { accountRoutes } from '@biz/hola/auth/account.routes.js'
import { authRoutes } from '@biz/hola/auth/auth.routes.js'
import { authEmailRoutes } from '@biz/hola/auth/auth.email.routes.js'
import { authOAuthRoutes } from '@biz/hola/auth/auth.oauth.routes.js'
import { automationRoutes } from '@biz/hola/openbot/automations.routes.js'
import { assetRoutes } from '@biz/hola/openbot/assets.routes.js'
import { fsRoutes } from '@biz/hola/openbot/fs.routes.js'
import { harnessRoutes } from '@biz/hola/openbot/harness.routes.js'
import { projectRoutes } from '@biz/hola/openbot/projects.routes.js'
import { providerRoutes } from '@biz/hola/openbot/providers.routes.js'
import { resourceRoutes } from '@biz/hola/openbot/resources.routes.js'
import { taskRoutes } from '@biz/hola/openbot/tasks.routes.js'
import { webcliRoutes } from '@biz/hola/openbot/webcli.routes.js'
import { chatRoutes } from '@biz/hola/chat/chat.routes.js'
import { hostRoutes } from '@biz/hola/host/host.routes.js'
import { sessionRoutes } from '@biz/hola/session/session.routes.js'
import { adminRoutes } from '@biz/manager/admin.routes.js'
import { managerRoutes } from '@biz/manager/auth.routes.js'
import { holaRoutes } from '@biz/manager/hola.routes.js'
import { hubAdminRoutes } from '@biz/hub/hub.admin.routes.js'
import { hubRoutes } from '@biz/hub/hub.routes.js'
import { API_ROUTES, mountRouteGroup } from '@biz/router.js'

/**
 * 注册 API 服务的全部路由与全局鉴权中间件。
 *
 * 路由前缀统一来自 `API_ROUTES`，本函数只保留显式的模块挂载清单。
 *
 * @param app Fastify 实例
 * @returns 注册完成后 resolve；路由前缀与 `docs/api.md` 保持一致
 * @throws 任一插件注册失败时由 Fastify 抛出
 */
export async function registerApiRoutes(app: FastifyInstance): Promise<void> {
  registerAuthGuards(app)

  await mountRouteGroup(app, API_ROUTES.auth, authRoutes)
  await mountRouteGroup(app, API_ROUTES.auth, authEmailRoutes)
  await mountRouteGroup(app, API_ROUTES.auth, authOAuthRoutes)
  await mountRouteGroup(app, API_ROUTES.account, accountRoutes)
  await mountRouteGroup(app, API_ROUTES.sessions, sessionRoutes)
  await mountRouteGroup(app, API_ROUTES.fs, fsRoutes)
  await mountRouteGroup(app, API_ROUTES.assets, assetRoutes)
  await mountRouteGroup(app, API_ROUTES.projects, projectRoutes)
  await mountRouteGroup(app, API_ROUTES.providers, providerRoutes)
  await mountRouteGroup(app, API_ROUTES.tasks, taskRoutes)
  await mountRouteGroup(app, API_ROUTES.automations, automationRoutes)
  await mountRouteGroup(app, API_ROUTES.resources, resourceRoutes)
  await mountRouteGroup(app, API_ROUTES.harness, harnessRoutes)
  await mountRouteGroup(app, API_ROUTES.webcli, webcliRoutes)
  await mountRouteGroup(app, API_ROUTES.chat, chatRoutes)
  await mountRouteGroup(app, API_ROUTES.hosts, hostRoutes)
  await mountRouteGroup(app, API_ROUTES.manager, managerRoutes)
  await mountRouteGroup(app, API_ROUTES.manager, adminRoutes)
  await mountRouteGroup(app, API_ROUTES.manager, holaRoutes)
  await mountRouteGroup(app, API_ROUTES.hub, hubRoutes)
  await mountRouteGroup(app, API_ROUTES.hub, hubAdminRoutes)
}
