/**
 * @name admin.test.ts
 * @description 自动化测试：manager administration
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { env } from '../../../../../src/servers/common/libs/env.js'
import { db } from '../../../../../src/servers/common/database/client.js'
import {
  auditLogs,
  managers,
  managerRoles,
  roles,
  userRoles,
  users,
} from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `mgr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const USER_EMAIL = `${PREFIX}-user@colax.manager.test`
const OP_EMAIL = `${PREFIX}-op@colax.manager.test`
const ROLE_CODE = `${PREFIX.replaceAll('-', '_')}_role`

let app: FastifyInstance
let adminToken: string
let userToken: string
let userId: string
let operatorId: string
let operatorToken: string

const createdUserIds: string[] = []
const createdManagerIds: string[] = []
const createdRoleCodes: string[] = []

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function loginManager(email: string, password: string) {
  return app.inject({
    method: 'POST',
    url: '/manager/auth/login',
    payload: { email, password },
  })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()

  const adminLogin = await loginManager(env.SEED_MANAGER_EMAIL, env.SEED_MANAGER_PASSWORD)
  expect(adminLogin.statusCode).toBe(200)
  adminToken = adminLogin.json().tokens.accessToken

  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email: USER_EMAIL, password: 'password-123', displayName: 'Manager Test User' },
  })
  expect(registered.statusCode).toBe(201)
  userId = registered.json().user.id
  userToken = registered.json().tokens.accessToken
  createdUserIds.push(userId)
})

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db.delete(userRoles).where(inArray(userRoles.userId, createdUserIds))
    await db.delete(users).where(inArray(users.id, createdUserIds))
  }
  if (createdManagerIds.length > 0) {
    await db.delete(managerRoles).where(inArray(managerRoles.managerId, createdManagerIds))
    await db.delete(managers).where(inArray(managers.id, createdManagerIds))
  }
  if (createdRoleCodes.length > 0) {
    await db.delete(roles).where(inArray(roles.code, createdRoleCodes))
  }
  const targetIds = [...createdUserIds, ...createdManagerIds, ...createdRoleCodes]
  if (targetIds.length > 0) {
    await db.delete(auditLogs).where(inArray(auditLogs.targetId, targetIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('manager administration', () => {
  it('lists users with their roles and filters by query', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/manager/users?query=${encodeURIComponent(USER_EMAIL)}`,
      headers: bearer(adminToken),
    })

    expect(response.statusCode).toBe(200)
    const body = response.json()
    expect(body.total).toBe(1)
    expect(body.users).toHaveLength(1)
    expect(body.users[0]).toMatchObject({ email: USER_EMAIL, status: 'active' })
    expect(body.users[0].roles).toContain('user')
  })

  it('returns 404 for an unknown user', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/manager/users/00000000-0000-0000-0000-000000000000',
      headers: bearer(adminToken),
    })
    expect(response.statusCode).toBe(404)
    expect(response.json().error.code).toBe('USER_NOT_FOUND')
  })

  it('updates a user status and writes an audit entry', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/manager/users/${userId}/status`,
      headers: bearer(adminToken),
      payload: { status: 'disabled' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().user.status).toBe('disabled')

    const logs = await app.inject({
      method: 'GET',
      url: '/manager/audit-logs?action=user.status.update',
      headers: bearer(adminToken),
    })
    expect(logs.statusCode).toBe(200)
    expect(logs.json().logs.some((item: { targetId: string }) => item.targetId === userId)).toBe(
      true,
    )

    await app.inject({
      method: 'PATCH',
      url: `/manager/users/${userId}/status`,
      headers: bearer(adminToken),
      payload: { status: 'active' },
    })
  })

  it('serves seeded roles and permissions', async () => {
    const rolesResponse = await app.inject({
      method: 'GET',
      url: '/manager/roles',
      headers: bearer(adminToken),
    })
    expect(rolesResponse.statusCode).toBe(200)
    const superAdmin = rolesResponse
      .json()
      .roles.find((role: { code: string }) => role.code === 'super_admin')
    expect(superAdmin.builtIn).toBe(true)
    expect(superAdmin.permissions).toContain('role:write')

    const permissionsResponse = await app.inject({
      method: 'GET',
      url: '/manager/permissions',
      headers: bearer(adminToken),
    })
    expect(permissionsResponse.statusCode).toBe(200)
    expect(
      permissionsResponse.json().permissions.map((item: { code: string }) => item.code),
    ).toContain('user:read')
  })

  it('creates, updates and deletes a custom role', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/manager/roles',
      headers: bearer(adminToken),
      payload: {
        code: ROLE_CODE,
        name: '测试角色',
        scope: 'user',
        permissionCodes: ['session:read'],
      },
    })
    expect(created.statusCode).toBe(201)
    createdRoleCodes.push(ROLE_CODE)
    expect(created.json().role.permissions).toEqual(['session:read'])

    const updated = await app.inject({
      method: 'PATCH',
      url: `/manager/roles/${ROLE_CODE}`,
      headers: bearer(adminToken),
      payload: { name: '测试角色（改）', permissionCodes: ['session:read', 'session:create'] },
    })
    expect(updated.statusCode).toBe(200)
    expect(updated.json().role.name).toBe('测试角色（改）')
    expect(updated.json().role.permissions).toHaveLength(2)

    const builtIn = await app.inject({
      method: 'DELETE',
      url: '/manager/roles/operator',
      headers: bearer(adminToken),
    })
    expect(builtIn.statusCode).toBe(409)
    expect(builtIn.json().error.code).toBe('ROLE_BUILTIN_READONLY')
  })

  it('assigns roles to a user and refuses to delete an assigned role', async () => {
    const assigned = await app.inject({
      method: 'PUT',
      url: `/manager/users/${userId}/roles`,
      headers: bearer(adminToken),
      payload: { roleCodes: ['user', ROLE_CODE] },
    })
    expect(assigned.statusCode).toBe(200)
    expect(assigned.json().roles).toEqual(['user', ROLE_CODE].toSorted())

    const inUse = await app.inject({
      method: 'DELETE',
      url: `/manager/roles/${ROLE_CODE}`,
      headers: bearer(adminToken),
    })
    expect(inUse.statusCode).toBe(409)
    expect(inUse.json().error.code).toBe('ROLE_IN_USE')

    await app.inject({
      method: 'PUT',
      url: `/manager/users/${userId}/roles`,
      headers: bearer(adminToken),
      payload: { roleCodes: ['user'] },
    })
    const removed = await app.inject({
      method: 'DELETE',
      url: `/manager/roles/${ROLE_CODE}`,
      headers: bearer(adminToken),
    })
    expect(removed.statusCode).toBe(204)
  })

  it('creates a manager and enforces missing permissions', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/manager/managers',
      headers: bearer(adminToken),
      payload: {
        email: OP_EMAIL,
        password: 'password-123',
        displayName: '测试运营',
        roleCodes: ['operator'],
      },
    })
    expect(created.statusCode).toBe(201)
    operatorId = created.json().manager.id
    createdManagerIds.push(operatorId)
    expect(created.json().manager.roles).toEqual(['operator'])

    const operatorLogin = await loginManager(OP_EMAIL, 'password-123')
    expect(operatorLogin.statusCode).toBe(200)
    operatorToken = operatorLogin.json().tokens.accessToken

    const denied = await app.inject({
      method: 'GET',
      url: '/manager/roles',
      headers: bearer(operatorToken),
    })
    expect(denied.statusCode).toBe(403)
    expect(denied.json().error.code).toBe('MISSING_PERMISSION')

    const allowed = await app.inject({
      method: 'GET',
      url: '/manager/users',
      headers: bearer(operatorToken),
    })
    expect(allowed.statusCode).toBe(200)
  })

  it('updates a manager status and role set', async () => {
    const assigned = await app.inject({
      method: 'PUT',
      url: `/manager/managers/${operatorId}/roles`,
      headers: bearer(adminToken),
      payload: { roleCodes: ['admin'] },
    })
    expect(assigned.statusCode).toBe(200)
    expect(assigned.json().roles).toEqual(['admin'])

    const reloaded = await app.inject({
      method: 'GET',
      url: '/manager/roles',
      headers: bearer(operatorToken),
    })
    expect(reloaded.statusCode).toBe(200)

    const disabled = await app.inject({
      method: 'PATCH',
      url: `/manager/managers/${operatorId}/status`,
      headers: bearer(adminToken),
      payload: { status: 'disabled' },
    })
    expect(disabled.statusCode).toBe(200)
    expect(disabled.json().manager.status).toBe('disabled')

    const blocked = await loginManager(OP_EMAIL, 'password-123')
    expect(blocked.statusCode).toBe(403)
    expect(blocked.json().error.code).toBe('ACCOUNT_DISABLED')
  })

  it('rejects role codes that are outside the subject scope', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: `/manager/users/${userId}/roles`,
      headers: bearer(adminToken),
      payload: { roleCodes: ['super_admin'] },
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('ROLE_SCOPE_MISMATCH')
  })

  it('refuses management routes without a manager token', async () => {
    const response = await app.inject({ method: 'GET', url: '/manager/users' })
    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('UNAUTHORIZED')
  })

  it('refuses a product-user token on manager routes', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/manager/users',
      headers: bearer(userToken),
    })
    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('INVALID_TOKEN')
  })
})
