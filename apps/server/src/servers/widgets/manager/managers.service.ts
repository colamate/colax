/**
 * @name managers.service.ts
 * @description Server servers/widgets/manager/managers.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { desc, eq, inArray } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { managerRoles, managers } from '@common/database/schema.js'
import { conflict, notFound } from '@common/libs/app-error.js'
import { hashPassword } from '@common/libs/password.js'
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

export interface PublicManager {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

function toPublicManager(row: typeof managers.$inferSelect, roleCodes: string[]): PublicManager {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    lastLoginAt: row.lastLoginAt === null ? null : row.lastLoginAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    roles: roleCodes,
  }
}

async function decorateManagers(
  rows: Array<typeof managers.$inferSelect>,
): Promise<PublicManager[]> {
  if (rows.length === 0) {
    return []
  }
  const ids = rows.map((row) => row.id)
  const assignments = await db
    .select({ id: managerRoles.managerId, code: managerRoles.roleCode })
    .from(managerRoles)
    .where(inArray(managerRoles.managerId, ids))
  const byId = new Map<string, string[]>()
  for (const assignment of assignments) {
    const list = byId.get(assignment.id) ?? []
    list.push(assignment.code)
    byId.set(assignment.id, list)
  }
  return rows.map((row) => toPublicManager(row, byId.get(row.id) ?? []))
}

export async function listManagers(query: PageQuery): Promise<Paginated<PublicManager>> {
  const where = buildWhere(managers, query)
  const rows = await db
    .select()
    .from(managers)
    .where(where)
    .orderBy(desc(managers.createdAt))
    .limit(query.pageSize)
    .offset(offsetOf(query))

  return {
    items: await decorateManagers(rows),
    total: await totalOf(managers, where),
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getManager(id: string): Promise<{ manager: PublicManager }> {
  const [row] = await db.select().from(managers).where(eq(managers.id, id)).limit(1)
  if (!row) {
    throw notFound('管理员不存在', 'MANAGER_NOT_FOUND')
  }
  return { manager: toPublicManager(row, await rolesForSubject('manager', id)) }
}

export interface CreateManagerInput {
  email: string
  password: string
  displayName: string
  roleCodes: string[]
}

export async function createManager(
  input: CreateManagerInput,
  ctx: AdminContext,
): Promise<{ manager: PublicManager }> {
  const email = input.email.toLowerCase()
  const [duplicate] = await db
    .select({ id: managers.id })
    .from(managers)
    .where(eq(managers.email, email))
    .limit(1)
  if (duplicate) {
    throw conflict('邮箱已被使用', 'EMAIL_TAKEN')
  }
  await assertAssignableRoles(input.roleCodes, 'manager')

  const id = randomUUID()
  await db.transaction(async (tx) => {
    await tx.insert(managers).values({
      id,
      email,
      displayName: input.displayName,
      passwordHash: await hashPassword(input.password),
    })
    if (input.roleCodes.length > 0) {
      await tx
        .insert(managerRoles)
        .values(input.roleCodes.map((code) => ({ managerId: id, roleCode: code })))
    }
  })

  await writeAudit(ctx, 'manager.create', 'manager', id, {
    email,
    roleCodes: input.roleCodes,
  })
  const created = await getManager(id)
  return created
}

export async function setManagerStatus(
  id: string,
  status: 'active' | 'disabled',
  ctx: AdminContext,
): Promise<{ manager: PublicManager }> {
  const existing = await getManager(id)
  await db.update(managers).set({ status }).where(eq(managers.id, id))
  await writeAudit(ctx, 'manager.status.update', 'manager', id, {
    from: existing.manager.status,
    to: status,
  })
  return { manager: { ...existing.manager, status } }
}

export async function setManagerRoles(
  id: string,
  roleCodes: string[],
  ctx: AdminContext,
): Promise<{ roles: string[] }> {
  await getManager(id)
  await assertAssignableRoles(roleCodes, 'manager')
  await replaceRoles('manager', id, roleCodes)
  await writeAudit(ctx, 'manager.roles.update', 'manager', id, { roleCodes })
  return { roles: [...roleCodes].toSorted() }
}
