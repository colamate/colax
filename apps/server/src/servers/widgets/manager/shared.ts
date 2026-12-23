/**
 * @name shared.ts
 * @description Request metadata plus the authenticated manager id, used for audit rows.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, count, eq, inArray, like, or } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { managerRoles, managers, roles, userRoles, users } from '@common/database/schema.js'
import { badRequest } from '@common/libs/app-error.js'
import type { RequestContext } from '@common/libs/request-context.js'

/** Request metadata plus the authenticated manager id, used for audit rows. */
export interface AdminContext extends RequestContext {
  actorId: string
}

export interface PageQuery {
  query?: string
  status?: 'active' | 'disabled'
  page: number
  pageSize: number
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export type AccountTable = typeof users | typeof managers

export function offsetOf(query: Pick<PageQuery, 'page' | 'pageSize'>): number {
  return (query.page - 1) * query.pageSize
}

export function buildWhere(table: AccountTable, query: PageQuery) {
  const conditions = []
  if (query.status !== undefined) {
    conditions.push(eq(table.status, query.status))
  }
  if (query.query !== undefined && query.query.length > 0) {
    const pattern = `%${query.query}%`
    conditions.push(or(like(table.email, pattern), like(table.displayName, pattern)))
  }
  return conditions.length === 0 ? undefined : and(...conditions)
}

export async function totalOf(
  table: AccountTable,
  where: ReturnType<typeof buildWhere> | undefined,
): Promise<number> {
  const rows = await db.select({ value: count() }).from(table).where(where)
  return Number(rows[0]?.value ?? 0)
}

export async function rolesForSubject(kind: 'user' | 'manager', id: string): Promise<string[]> {
  if (kind === 'user') {
    const rows = await db
      .select({ code: userRoles.roleCode })
      .from(userRoles)
      .where(eq(userRoles.userId, id))
    return rows.map((row) => row.code)
  }

  const rows = await db
    .select({ code: managerRoles.roleCode })
    .from(managerRoles)
    .where(eq(managerRoles.managerId, id))
  return rows.map((row) => row.code)
}

export async function replaceRoles(kind: 'user' | 'manager', id: string, roleCodes: string[]) {
  const table = kind === 'user' ? userRoles : managerRoles
  const column = kind === 'user' ? userRoles.userId : managerRoles.managerId
  await db.transaction(async (tx) => {
    await tx.delete(table).where(eq(column, id))
    if (roleCodes.length > 0) {
      await tx
        .insert(table)
        .values(
          roleCodes.map((code) =>
            kind === 'user' ? { userId: id, roleCode: code } : { managerId: id, roleCode: code },
          ),
        )
    }
  })
}

export async function assertAssignableRoles(roleCodes: string[], kind: 'user' | 'manager') {
  if (roleCodes.length === 0) {
    return
  }
  const unique = [...new Set(roleCodes)]
  const found = await db.select().from(roles).where(inArray(roles.code, unique))
  const byCode = new Map(found.map((role) => [role.code, role]))
  if (byCode.size !== unique.length) {
    const missing = unique.filter((code) => !byCode.has(code))
    throw badRequest(`未知角色: ${missing.join(', ')}`, 'ROLE_NOT_FOUND')
  }
  for (const code of unique) {
    const role = byCode.get(code)
    if (role === undefined) {
      continue
    }
    if (kind === 'user' && role.scope === 'manager') {
      throw badRequest(`角色 ${code} 不能分配给注册用户`, 'ROLE_SCOPE_MISMATCH')
    }
    if (kind === 'manager' && role.scope === 'user') {
      throw badRequest(`角色 ${code} 不能分配给管理员`, 'ROLE_SCOPE_MISMATCH')
    }
  }
}
