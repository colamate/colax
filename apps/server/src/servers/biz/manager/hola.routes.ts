/**
 * @name hola.routes.ts
 * @description Alpha Admin 的 Hola 运营接口：会话看板/日志与运营商看板/CRUD。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify'

import { requestContext } from '@common/libs/request-context.js'
import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import {
  DashboardQuerySchema,
  CreateOperatorSchema,
  HolaSessionListQuerySchema,
  IdParamSchema,
  ListQuerySchema,
  UpdateOperatorSchema,
} from '@biz/manager/admin.schemas.js'
import { getSessionDashboard, getOperatorDashboard } from '@widget/manager/hola-metrics.service.js'
import {
  getAdminSession,
  listAdminSessions,
  previewAdminSession,
} from '@widget/manager/hola-sessions.service.js'
import {
  createOperator,
  deleteOperator,
  getOperator,
  listOperators,
  updateOperator,
} from '@widget/manager/operators.service.js'
import type { AdminContext } from '@widget/manager/shared.js'

function contextOf(request: FastifyRequest): AdminContext {
  const actorId = request.auth?.sub
  if (actorId === undefined) {
    throw new Error('authenticateManager must populate request.auth')
  }
  return { ...requestContext(request), actorId }
}

function idOf(request: FastifyRequest): string {
  return parseInput(IdParamSchema, request.params).id
}

/** Alpha Admin 的 Hola 运营接口：会话看板/日志与运营商看板/CRUD。 */
export async function holaRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateManager)

  app.get(
    API_ROUTES.manager.path.holaSessionsDashboard,
    { preHandler: [app.requirePermission('hola:session:read')] },
    async (request) => {
      const { granularity } = parseInput(DashboardQuerySchema, request.query)
      return { dashboard: await getSessionDashboard(granularity) }
    },
  )

  app.get(
    API_ROUTES.manager.path.holaSessions,
    { preHandler: [app.requirePermission('hola:session:read')] },
    async (request) => {
      const page = await listAdminSessions(parseInput(HolaSessionListQuerySchema, request.query))
      return { sessions: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
    },
  )

  app.get(
    API_ROUTES.manager.path.holaSession,
    { preHandler: [app.requirePermission('hola:session:read')] },
    async (request) => getAdminSession(idOf(request)),
  )

  app.get(
    API_ROUTES.manager.path.holaSessionPreview,
    { preHandler: [app.requirePermission('hola:session:read')] },
    async (request) => previewAdminSession(idOf(request)),
  )

  app.get(
    API_ROUTES.manager.path.holaOperatorsDashboard,
    { preHandler: [app.requirePermission('operator:read')] },
    async (request) => {
      const input = parseInput(DashboardQuerySchema, request.query)
      return {
        dashboard: await getOperatorDashboard(input.granularity, input.operatorId),
      }
    },
  )

  app.get(
    API_ROUTES.manager.path.holaOperators,
    { preHandler: [app.requirePermission('operator:read')] },
    async (request) => {
      const page = await listOperators(parseInput(ListQuerySchema, request.query))
      return {
        operators: page.items,
        total: page.total,
        page: page.page,
        pageSize: page.pageSize,
      }
    },
  )

  app.get(
    API_ROUTES.manager.path.holaOperator,
    { preHandler: [app.requirePermission('operator:read')] },
    async (request) => getOperator(idOf(request)),
  )

  app.post(
    API_ROUTES.manager.path.holaOperators,
    { preHandler: [app.requirePermission('operator:write')] },
    async (request, reply) => {
      const input = parseInput(CreateOperatorSchema, request.body)
      return reply.code(201).send(await createOperator(input, contextOf(request)))
    },
  )

  app.patch(
    API_ROUTES.manager.path.holaOperator,
    { preHandler: [app.requirePermission('operator:write')] },
    async (request) => {
      const input = parseInput(UpdateOperatorSchema, request.body)
      return updateOperator(idOf(request), input, contextOf(request))
    },
  )

  app.delete(
    API_ROUTES.manager.path.holaOperator,
    { preHandler: [app.requirePermission('operator:write')] },
    async (request, reply) => {
      await deleteOperator(idOf(request), contextOf(request))
      return reply.code(204).send()
    },
  )
}
