/**
 * @name users.service.ts
 * @description 管理端注册用户服务：检索、启停/黑名单、角色与运营商归属。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessions, operators, userRoles, users } from '@common/database/schema.js'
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
  operatorId: string | null
  operatorName: string | null
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface PublicUserDetail extends PublicUser {
  sessionCount: number
  lastSessionAt: string | null
}

function toPublicUser(
  row: typeof users.$inferSelect,
  roleCodes: string[],
  operatorName: string | null,
): PublicUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    avatarUrl: row.avatarUrl,
    operatorId: row.operatorId,
    operatorName,
    lastLoginAt: row.lastLoginAt === null ? null : row.lastLoginAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    roles: roleCodes,
  }
}

async function operatorNamesFor(
  rows: Array<typeof users.$inferSelect>,
): Promise<Map<string, string>> {
  const ids = [
    ...new Set(rows.map((row) => row.operatorId).filter((id): id is string => id !== null)),
  ]
  if (ids.length === 0) return new Map()
  const found = await db
    .select({ id: operators.id, name: operators.name })
    .from(operators)
    .where(inArray(operators.id, ids))
  return new Map(found.map((item) => [item.id, item.name]))
}

async function decorateUsers(rows: Array<typeof users.$inferSelect>): Promise<PublicUser[]> {
  if (rows.length === 0) {
    return []
  }
  const ids = rows.map((row) => row.id)
  const [assignments, operatorNames] = await Promise.all([
    db
      .select({ id: userRoles.userId, code: userRoles.roleCode })
      .from(userRoles)
      .where(inArray(userRoles.userId, ids)),
    operatorNamesFor(rows),
  ])
  const byId = new Map<string, string[]>()
  for (const assignment of assignments) {
    const list = byId.get(assignment.id) ?? []
    list.push(assignment.code)
    byId.set(assignment.id, list)
  }
  return rows.map((row) =>
    toPublicUser(
      row,
      byId.get(row.id) ?? [],
      row.operatorId === null ? null : (operatorNames.get(row.operatorId) ?? null),
    ),
  )
}

/**
 * 分页检索注册用户，支持关键词、状态与运营商筛选。
 *
 * @param query 分页与筛选条件
 * @returns 用户分页结果
 */
export async function listUsers(
  query: PageQuery & { operatorId?: string },
): Promise<Paginated<PublicUser>> {
  const baseWhere = buildWhere(users, query)
  const where =
    query.operatorId === undefined
      ? baseWhere
      : baseWhere === undefined
        ? eq(users.operatorId, query.operatorId)
        : and(baseWhere, eq(users.operatorId, query.operatorId))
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

/**
 * 读取用户详情与 Hola 会话概览。
 *
 * @param id 用户 ID
 * @returns 用户详情
 * @throws 用户不存在时抛出 404 USER_NOT_FOUND
 */
export async function getUser(id: string): Promise<{ user: PublicUserDetail }> {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  if (!row) {
    throw notFound('用户不存在', 'USER_NOT_FOUND')
  }
  const operatorNames = await operatorNamesFor([row])
  const [sessionCount] = await db
    .select({ value: count() })
    .from(holaSessions)
    .where(and(eq(holaSessions.ownerId, id), isNull(holaSessions.deletedAt)))
  const [lastSession] = await db
    .select({ updatedAt: holaSessions.updatedAt })
    .from(holaSessions)
    .where(and(eq(holaSessions.ownerId, id), isNull(holaSessions.deletedAt)))
    .orderBy(desc(holaSessions.updatedAt))
    .limit(1)
  return {
    user: {
      ...toPublicUser(
        row,
        await rolesForSubject('user', id),
        row.operatorId === null ? null : (operatorNames.get(row.operatorId) ?? null),
      ),
      sessionCount: Number(sessionCount?.value ?? 0),
      lastSessionAt: lastSession?.updatedAt.toISOString() ?? null,
    },
  }
}

/**
 * 启用/禁用用户；禁用同时作为黑名单状态，阻止产品端登录与接口访问。
 *
 * @param id 用户 ID
 * @param status active 启用 / disabled 禁用（黑名单）
 * @param ctx 管理端操作上下文
 * @returns 更新后的用户详情
 */
export async function setUserStatus(
  id: string,
  status: 'active' | 'disabled',
  ctx: AdminContext,
): Promise<{ user: PublicUserDetail }> {
  const existing = await getUser(id)
  await db.update(users).set({ status }).where(eq(users.id, id))
  await writeAudit(ctx, 'user.status.update', 'user', id, {
    from: existing.user.status,
    to: status,
    blacklisted: status === 'disabled',
  })
  return { user: { ...existing.user, status } }
}

/**
 * 分配或解除用户所属运营商。
 *
 * @param id 用户 ID
 * @param operatorId 运营商 ID；null 表示解除归属
 * @param ctx 管理端操作上下文
 * @returns 更新后的用户详情
 * @throws 用户或运营商不存在时抛出 404
 */
export async function setUserOperator(
  id: string,
  operatorId: string | null,
  ctx: AdminContext,
): Promise<{ user: PublicUserDetail }> {
  const existing = await getUser(id)
  if (operatorId !== null) {
    const [operator] = await db
      .select({ id: operators.id })
      .from(operators)
      .where(eq(operators.id, operatorId))
      .limit(1)
    if (!operator) {
      throw notFound('运营商不存在', 'OPERATOR_NOT_FOUND')
    }
  }
  await db.update(users).set({ operatorId }).where(eq(users.id, id))
  await writeAudit(ctx, 'user.operator.update', 'user', id, {
    from: existing.user.operatorId,
    to: operatorId,
  })
  return getUser(id)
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
