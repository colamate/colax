/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance, FastifyRequest } from 'fastify'

import { requestContext } from '../../../common/libs/request-context.js'
import { parseInput } from '../../../common/libs/validation.js'
import { listAuditLogs } from '../../widget/module/manager/audit.service.js'
import {
  createManager,
  getManager,
  listManagers,
  setManagerRoles,
  setManagerStatus,
} from '../../widget/module/manager/managers.service.js'
import {
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  updateRole,
} from '../../widget/module/manager/roles.service.js'
import {
  getUser,
  listUsers,
  setUserRoles,
  setUserStatus,
} from '../../widget/module/manager/users.service.js'
import type { AdminContext } from '../../widget/module/manager/shared.js'
import {
  AuditListQuerySchema,
  CreateManagerSchema,
  CreateRoleSchema,
  IdParamSchema,
  ListQuerySchema,
  RoleCodeParamSchema,
  RoleListQuerySchema,
  SetRolesSchema,
  UpdateRoleSchema,
  UpdateStatusSchema,
} from './admin.schemas.js'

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

/** Manager administration APIs. All routes require a manager JWT plus a scope permission. */
export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateManager)

  // ---- 用户管理（Hola 注册用户） ----
  app.get('/users', { preHandler: [app.requirePermission('user:read')] }, async (request) => {
    const page = await listUsers(parseInput(ListQuerySchema, request.query))
    return { users: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
  })

  app.get('/users/:id', { preHandler: [app.requirePermission('user:read')] }, async (request) => {
    return getUser(idOf(request))
  })

  app.patch(
    '/users/:id/status',
    { preHandler: [app.requirePermission('user:write')] },
    async (request) => {
      const input = parseInput(UpdateStatusSchema, request.body)
      return setUserStatus(idOf(request), input.status, contextOf(request))
    },
  )

  app.put(
    '/users/:id/roles',
    { preHandler: [app.requirePermission('role:write')] },
    async (request) => {
      const input = parseInput(SetRolesSchema, request.body)
      return setUserRoles(idOf(request), input.roleCodes, contextOf(request))
    },
  )

  // ---- 权限管理：角色 / 权限 / 管理员账号 ----
  app.get('/roles', { preHandler: [app.requirePermission('role:read')] }, async (request) => {
    const { scope } = parseInput(RoleListQuerySchema, request.query)
    return { roles: await listRoles(scope) }
  })

  app.post(
    '/roles',
    { preHandler: [app.requirePermission('role:write')] },
    async (request, reply) => {
      const input = parseInput(CreateRoleSchema, request.body)
      return reply.code(201).send(await createRole(input, contextOf(request)))
    },
  )

  app.patch(
    '/roles/:code',
    { preHandler: [app.requirePermission('role:write')] },
    async (request) => {
      const { code } = parseInput(RoleCodeParamSchema, request.params)
      const input = parseInput(UpdateRoleSchema, request.body)
      return updateRole(code, input, contextOf(request))
    },
  )

  app.delete(
    '/roles/:code',
    { preHandler: [app.requirePermission('role:write')] },
    async (request, reply) => {
      const { code } = parseInput(RoleCodeParamSchema, request.params)
      await deleteRole(code, contextOf(request))
      return reply.code(204).send()
    },
  )

  app.get('/permissions', { preHandler: [app.requirePermission('role:read')] }, async () => {
    return { permissions: await listPermissions() }
  })

  app.get('/managers', { preHandler: [app.requirePermission('manager:read')] }, async (request) => {
    const page = await listManagers(parseInput(ListQuerySchema, request.query))
    return { managers: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
  })

  app.get(
    '/managers/:id',
    { preHandler: [app.requirePermission('manager:read')] },
    async (request) => {
      return getManager(idOf(request))
    },
  )

  app.post(
    '/managers',
    { preHandler: [app.requirePermission('manager:write')] },
    async (request, reply) => {
      const input = parseInput(CreateManagerSchema, request.body)
      return reply.code(201).send(await createManager(input, contextOf(request)))
    },
  )

  app.patch(
    '/managers/:id/status',
    { preHandler: [app.requirePermission('manager:write')] },
    async (request) => {
      const input = parseInput(UpdateStatusSchema, request.body)
      return setManagerStatus(idOf(request), input.status, contextOf(request))
    },
  )

  app.put(
    '/managers/:id/roles',
    { preHandler: [app.requirePermission('role:write')] },
    async (request) => {
      const input = parseInput(SetRolesSchema, request.body)
      return setManagerRoles(idOf(request), input.roleCodes, contextOf(request))
    },
  )

  // ---- 审计日志 ----
  app.get('/audit-logs', { preHandler: [app.requirePermission('audit:read')] }, async (request) => {
    const page = await listAuditLogs(parseInput(AuditListQuerySchema, request.query))
    return { logs: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
  })
}
