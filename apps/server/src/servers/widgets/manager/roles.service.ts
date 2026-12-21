/**
 * @name roles.service.ts
 * @description Server servers/widgets/manager/roles.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { asc, count, eq, inArray } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import {
  managerRoles,
  permissions,
  rolePermissions,
  roles,
  userRoles,
} from '@common/database/schema.js'
import { badRequest, conflict, notFound } from '@common/libs/app-error.js'
import { writeAudit } from '@widget/manager/audit.service.js'
import type { AdminContext } from '@widget/manager/shared.js'

const BUILT_IN_ROLES = new Set(['user', 'super_admin', 'admin', 'operator'])

export interface RoleDetail {
  code: string
  name: string
  description: string | null
  scope: 'user' | 'manager' | 'both'
  permissions: string[]
  userCount: number
  managerCount: number
  builtIn: boolean
}

export interface PermissionItem {
  code: string
  name: string
  description: string | null
}

export interface CreateRoleInput {
  code: string
  name: string
  description?: string
  scope: 'user' | 'manager' | 'both'
  permissionCodes: string[]
}

export interface UpdateRoleInput {
  name?: string
  description?: string
  permissionCodes?: string[]
}

export async function listRoles(scope?: 'user' | 'manager' | 'both'): Promise<RoleDetail[]> {
  const found = await db
    .select()
    .from(roles)
    .where(scope === undefined ? undefined : eq(roles.scope, scope))
    .orderBy(asc(roles.code))

  if (found.length === 0) {
    return []
  }

  const codes = found.map((role) => role.code)
  const [permissionRows, userCounts, managerCounts] = await Promise.all([
    db
      .select({ code: rolePermissions.roleCode, permission: rolePermissions.permissionCode })
      .from(rolePermissions)
      .where(inArray(rolePermissions.roleCode, codes)),
    db
      .select({ code: userRoles.roleCode, value: count() })
      .from(userRoles)
      .where(inArray(userRoles.roleCode, codes))
      .groupBy(userRoles.roleCode),
    db
      .select({ code: managerRoles.roleCode, value: count() })
      .from(managerRoles)
      .where(inArray(managerRoles.roleCode, codes))
      .groupBy(managerRoles.roleCode),
  ])

  const permissionsByRole = new Map<string, string[]>()
  for (const row of permissionRows) {
    const list = permissionsByRole.get(row.code) ?? []
    list.push(row.permission)
    permissionsByRole.set(row.code, list)
  }
  const userCountByRole = new Map(userCounts.map((row) => [row.code, Number(row.value)]))
  const managerCountByRole = new Map(managerCounts.map((row) => [row.code, Number(row.value)]))

  return found.map((role) => ({
    code: role.code,
    name: role.name,
    description: role.description,
    scope: role.scope,
    permissions: (permissionsByRole.get(role.code) ?? []).toSorted(),
    userCount: userCountByRole.get(role.code) ?? 0,
    managerCount: managerCountByRole.get(role.code) ?? 0,
    builtIn: BUILT_IN_ROLES.has(role.code),
  }))
}

async function requireRole(code: string): Promise<RoleDetail> {
  const found = await listRoles()
  const role = found.find((item) => item.code === code)
  if (role === undefined) {
    throw notFound('角色不存在', 'ROLE_NOT_FOUND')
  }
  return role
}

async function assertKnownPermissions(codes: string[]) {
  if (codes.length === 0) {
    return
  }
  const unique = [...new Set(codes)]
  const found = await db
    .select({ code: permissions.code })
    .from(permissions)
    .where(inArray(permissions.code, unique))
  if (found.length !== unique.length) {
    const missing = unique.filter((code) => !found.some((row) => row.code === code))
    throw badRequest(`未知权限: ${missing.join(', ')}`, 'PERMISSION_NOT_FOUND')
  }
}

export async function createRole(
  input: CreateRoleInput,
  ctx: AdminContext,
): Promise<{ role: RoleDetail }> {
  const [duplicate] = await db
    .select({ code: roles.code })
    .from(roles)
    .where(eq(roles.code, input.code))
    .limit(1)
  if (duplicate) {
    throw conflict('角色标识已存在', 'ROLE_EXISTS')
  }
  await assertKnownPermissions(input.permissionCodes)

  await db.transaction(async (tx) => {
    await tx.insert(roles).values({
      code: input.code,
      name: input.name,
      description: input.description ?? null,
      scope: input.scope,
    })
    if (input.permissionCodes.length > 0) {
      await tx.insert(rolePermissions).values(
        [...new Set(input.permissionCodes)].map((permissionCode) => ({
          roleCode: input.code,
          permissionCode,
        })),
      )
    }
  })

  await writeAudit(ctx, 'role.create', 'role', input.code, {
    scope: input.scope,
    permissionCodes: input.permissionCodes,
  })
  return { role: await requireRole(input.code) }
}

export async function updateRole(
  code: string,
  input: UpdateRoleInput,
  ctx: AdminContext,
): Promise<{ role: RoleDetail }> {
  const existing = await requireRole(code)
  if (existing.builtIn) {
    throw conflict('内置角色不可修改', 'ROLE_BUILTIN_READONLY')
  }
  if (input.permissionCodes !== undefined) {
    await assertKnownPermissions(input.permissionCodes)
  }

  await db.transaction(async (tx) => {
    if (input.name !== undefined || input.description !== undefined) {
      await tx
        .update(roles)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        })
        .where(eq(roles.code, code))
    }
    if (input.permissionCodes !== undefined) {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleCode, code))
      const unique = [...new Set(input.permissionCodes)]
      if (unique.length > 0) {
        await tx
          .insert(rolePermissions)
          .values(unique.map((permissionCode) => ({ roleCode: code, permissionCode })))
      }
    }
  })

  await writeAudit(ctx, 'role.update', 'role', code, {
    name: input.name,
    permissionCodes: input.permissionCodes,
  })
  return { role: await requireRole(code) }
}

export async function deleteRole(code: string, ctx: AdminContext): Promise<void> {
  const existing = await requireRole(code)
  if (existing.builtIn) {
    throw conflict('内置角色不可删除', 'ROLE_BUILTIN_READONLY')
  }
  if (existing.userCount > 0 || existing.managerCount > 0) {
    throw conflict('角色仍被分配，无法删除', 'ROLE_IN_USE')
  }
  await db.delete(roles).where(eq(roles.code, code))
  await writeAudit(ctx, 'role.delete', 'role', code, {})
}

export async function listPermissions(): Promise<PermissionItem[]> {
  const rows = await db.select().from(permissions).orderBy(asc(permissions.code))
  return rows.map((row) => ({ code: row.code, name: row.name, description: row.description }))
}
