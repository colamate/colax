/**
 * @name users.service.ts
 * @description Server servers/widgets/manager/users.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { desc, eq, inArray } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { userRoles, users } from '@common/database/schema.js'
import { notFound } from '@common/libs/app-error.js'
import { writeAudit } from '@widget/manager/audit.service.js'
import {
  buildWhere,
  offsetOf,
  replaceRoles,
  assertAssignableRoles,
  rolesForSubject,
  totalOf,
  type AdminContext,
  type PageQuery,
  type Paginated,
} from '@widget/manager/shared.js'

export interface PublicUser {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  avatarUrl: string | null
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

function toPublicUser(row: typeof users.$inferSelect, roleCodes: string[]): PublicUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    avatarUrl: row.avatarUrl,
    lastLoginAt: row.lastLoginAt === null ? null : row.lastLoginAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    roles: roleCodes,
  }
}

async function decorateUsers(rows: Array<typeof users.$inferSelect>): Promise<PublicUser[]> {
  if (rows.length === 0) {
    return []
  }
  const ids = rows.map((row) => row.id)
  const assignments = await db
    .select({ id: userRoles.userId, code: userRoles.roleCode })
    .from(userRoles)
    .where(inArray(userRoles.userId, ids))
  const byId = new Map<string, string[]>()
  for (const assignment of assignments) {
    const list = byId.get(assignment.id) ?? []
    list.push(assignment.code)
    byId.set(assignment.id, list)
  }
  return rows.map((row) => toPublicUser(row, byId.get(row.id) ?? []))
}

export async function listUsers(query: PageQuery): Promise<Paginated<PublicUser>> {
  const where = buildWhere(users, query)
  const rows = await db
    .select()
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(query.pageSize)
    .offset(offsetOf(query))

  return {
    items: await decorateUsers(rows),
    total: await totalOf(users, where),
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getUser(id: string): Promise<{ user: PublicUser }> {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  if (!row) {
    throw notFound('用户不存在', 'USER_NOT_FOUND')
  }
  return { user: toPublicUser(row, await rolesForSubject('user', id)) }
}

export async function setUserStatus(
  id: string,
  status: 'active' | 'disabled',
  ctx: AdminContext,
): Promise<{ user: PublicUser }> {
  const existing = await getUser(id)
  await db.update(users).set({ status }).where(eq(users.id, id))
  await writeAudit(ctx, 'user.status.update', 'user', id, {
    from: existing.user.status,
    to: status,
  })
  return { user: { ...existing.user, status } }
}

export async function setUserRoles(
  id: string,
  roleCodes: string[],
  ctx: AdminContext,
): Promise<{ roles: string[] }> {
  await getUser(id)
  await assertAssignableRoles(roleCodes, 'user')
  await replaceRoles('user', id, roleCodes)
  await writeAudit(ctx, 'user.roles.update', 'user', id, { roleCodes })
  return { roles: [...roleCodes].toSorted() }
}
