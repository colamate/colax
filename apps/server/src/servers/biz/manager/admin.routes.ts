/**
 * @name admin.routes.ts
 * @description Manager administration APIs. All routes require a manager JWT plus a scope permission.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify'

import { requestContext } from '@common/libs/request-context.js'
import { parseInput } from '@common/libs/validation.js'
import { listAuditLogs } from '@widget/manager/audit.service.js'
import {
  createManager,
  getManager,
  listManagers,
  setManagerRoles,
  setManagerStatus,
} from '@widget/manager/managers.service.js'
import {
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  updateRole,
} from '@widget/manager/roles.service.js'
import {
  getUser,
  listUsers,
  setUserOperator,
  setUserRoles,
  setUserStatus,
} from '@widget/manager/users.service.js'
import type { AdminContext } from '@widget/manager/shared.js'
import { API_ROUTES } from '@biz/router.js'
import {
  AuditListQuerySchema,
  CreateManagerSchema,
  CreateRoleSchema,
  IdParamSchema,
  ListQuerySchema,
  RoleCodeParamSchema,
  RoleListQuerySchema,
  SetRolesSchema,
  SetUserOperatorSchema,
  UpdateRoleSchema,
  UpdateStatusSchema,
  UserListQuerySchema,
} from '@biz/manager/admin.schemas.js'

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
  app.get(
    API_ROUTES.manager.path.users,
    { preHandler: [app.requirePermission('user:read')] },
    async (request) => {
      const page = await listUsers(parseInput(UserListQuerySchema, request.query))
      return { users: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
    },
  )

  app.get(
    API_ROUTES.manager.path.user,
    { preHandler: [app.requirePermission('user:read')] },
    async (request) => {
      return getUser(idOf(request))
    },
  )

  app.patch(
    API_ROUTES.manager.path.userStatus,
    { preHandler: [app.requirePermission('user:write')] },
    async (request) => {
      const input = parseInput(UpdateStatusSchema, request.body)
      return setUserStatus(idOf(request), input.status, contextOf(request))
    },
  )

  app.put(
    API_ROUTES.manager.path.userRoles,
    { preHandler: [app.requirePermission('role:write')] },
    async (request) => {
      const input = parseInput(SetRolesSchema, request.body)
      return setUserRoles(idOf(request), input.roleCodes, contextOf(request))
    },
  )

  app.put(
    API_ROUTES.manager.path.userOperator,
    { preHandler: [app.requirePermission('user:write')] },
    async (request) => {
      const input = parseInput(SetUserOperatorSchema, request.body)
      return setUserOperator(idOf(request), input.operatorId, contextOf(request))
    },
  )

  // ---- 权限管理：角色 / 权限 / 管理员账号 ----
  app.get(
    API_ROUTES.manager.path.roles,
    { preHandler: [app.requirePermission('role:read')] },
    async (request) => {
      const { scope } = parseInput(RoleListQuerySchema, request.query)
      return { roles: await listRoles(scope) }
    },
  )

  app.post(
    API_ROUTES.manager.path.roles,
    { preHandler: [app.requirePermission('role:write')] },
    async (request, reply) => {
      const input = parseInput(CreateRoleSchema, request.body)
      return reply.code(201).send(await createRole(input, contextOf(request)))
    },
  )

  app.patch(
    API_ROUTES.manager.path.role,
    { preHandler: [app.requirePermission('role:write')] },
    async (request) => {
      const { code } = parseInput(RoleCodeParamSchema, request.params)
      const input = parseInput(UpdateRoleSchema, request.body)
      return updateRole(code, input, contextOf(request))
    },
  )

  app.delete(
    API_ROUTES.manager.path.role,
    { preHandler: [app.requirePermission('role:write')] },
    async (request, reply) => {
      const { code } = parseInput(RoleCodeParamSchema, request.params)
      await deleteRole(code, contextOf(request))
      return reply.code(204).send()
    },
  )

  app.get(
    API_ROUTES.manager.path.permissions,
    { preHandler: [app.requirePermission('role:read')] },
    async () => {
      return { permissions: await listPermissions() }
    },
  )

  app.get(
    API_ROUTES.manager.path.managers,
    { preHandler: [app.requirePermission('manager:read')] },
    async (request) => {
      const page = await listManagers(parseInput(ListQuerySchema, request.query))
      return { managers: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
    },
  )

  app.get(
    API_ROUTES.manager.path.manager,
    { preHandler: [app.requirePermission('manager:read')] },
    async (request) => {
      return getManager(idOf(request))
    },
  )

  app.post(
    API_ROUTES.manager.path.managers,
    { preHandler: [app.requirePermission('manager:write')] },
    async (request, reply) => {
      const input = parseInput(CreateManagerSchema, request.body)
      return reply.code(201).send(await createManager(input, contextOf(request)))
    },
  )

  app.patch(
    API_ROUTES.manager.path.managerStatus,
    { preHandler: [app.requirePermission('manager:write')] },
    async (request) => {
      const input = parseInput(UpdateStatusSchema, request.body)
      return setManagerStatus(idOf(request), input.status, contextOf(request))
    },
  )

  app.put(
    API_ROUTES.manager.path.managerRoles,
    { preHandler: [app.requirePermission('role:write')] },
    async (request) => {
      const input = parseInput(SetRolesSchema, request.body)
      return setManagerRoles(idOf(request), input.roleCodes, contextOf(request))
    },
  )

  // ---- 审计日志 ----
  app.get(
    API_ROUTES.manager.path.auditLogs,
    { preHandler: [app.requirePermission('audit:read')] },
    async (request) => {
      const page = await listAuditLogs(parseInput(AuditListQuerySchema, request.query))
      return { logs: page.items, total: page.total, page: page.page, pageSize: page.pageSize }
    },
  )
}
