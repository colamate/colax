/**
 * @name operators.service.ts
 * @description 运营商领域服务：列表检索、增删改查、关联用户数统计与管理端审计。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, count, desc, eq, inArray, like, ne, or } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { operators, users } from '@common/database/schema.js'
import { conflict, notFound } from '@common/libs/app-error.js'
import { writeAudit } from '@widget/manager/audit.service.js'
import { offsetOf, type AdminContext, type Paginated } from '@widget/manager/shared.js'

export interface PublicOperator {
  id: string
  code: string
  name: string
  contactName: string | null
  contactEmail: string | null
  contactPhone: string | null
  description: string | null
  status: 'active' | 'disabled'
  userCount: number
  createdAt: string
  updatedAt: string
}

export interface OperatorListQuery {
  query?: string
  status?: 'active' | 'disabled'
  page: number
  pageSize: number
}

export interface OperatorInput {
  code: string
  name: string
  contactName?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  description?: string | null
  status?: 'active' | 'disabled'
}

function blankToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function toPublic(row: typeof operators.$inferSelect, userCount: number): PublicOperator {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    description: row.description,
    status: row.status,
    userCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function userCountsFor(ids: readonly string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map()
  const rows = await db
    .select({ operatorId: users.operatorId, value: count() })
    .from(users)
    .where(inArray(users.operatorId, [...ids]))
    .groupBy(users.operatorId)
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.operatorId !== null) counts.set(row.operatorId, Number(row.value))
  }
  return counts
}

/**
 * 分页查询运营商，支持名称/编码/联系人检索与状态筛选。
 *
 * @param query 分页与筛选条件
 * @returns 运营商分页结果（含关联用户数）
 */
export async function listOperators(query: OperatorListQuery): Promise<Paginated<PublicOperator>> {
  const conditions = []
  if (query.status !== undefined) {
    conditions.push(eq(operators.status, query.status))
  }
  if (query.query !== undefined && query.query.trim() !== '') {
    const pattern = `%${query.query.trim()}%`
    conditions.push(
      or(
        like(operators.name, pattern),
        like(operators.code, pattern),
        like(operators.contactName, pattern),
        like(operators.contactEmail, pattern),
      ),
    )
  }
  const where = conditions.length === 0 ? undefined : and(...conditions)
  const rows = await db
    .select()
    .from(operators)
    .where(where)
    .orderBy(desc(operators.createdAt))
    .limit(query.pageSize)
    .offset(offsetOf(query))
  const counted = await db.select({ value: count() }).from(operators).where(where)
  const counts = await userCountsFor(rows.map((row) => row.id))
  return {
    items: rows.map((row) => toPublic(row, counts.get(row.id) ?? 0)),
    total: Number(counted[0]?.value ?? 0),
    page: query.page,
    pageSize: query.pageSize,
  }
}

/**
 * 读取单个运营商详情。
 *
 * @param id 运营商 ID
 * @returns 运营商详情
 * @throws 运营商不存在时抛出 404 OPERATOR_NOT_FOUND
 */
export async function getOperator(id: string): Promise<{ operator: PublicOperator }> {
  const [row] = await db.select().from(operators).where(eq(operators.id, id)).limit(1)
  if (!row) {
    throw notFound('运营商不存在', 'OPERATOR_NOT_FOUND')
  }
  const counts = await userCountsFor([id])
  return { operator: toPublic(row, counts.get(id) ?? 0) }
}

/**
 * 新建运营商并写入审计日志。
 *
 * @param input 运营商字段
 * @param ctx 管理端操作上下文
 * @returns 新建后的运营商
 * @throws 编码重复时抛出 409 OPERATOR_CODE_TAKEN
 */
export async function createOperator(
  input: OperatorInput,
  ctx: AdminContext,
): Promise<{ operator: PublicOperator }> {
  const code = input.code.trim()
  const [duplicate] = await db
    .select({ id: operators.id })
    .from(operators)
    .where(eq(operators.code, code))
    .limit(1)
  if (duplicate) {
    throw conflict('运营商编码已存在', 'OPERATOR_CODE_TAKEN')
  }

  const id = randomUUID()
  await db.insert(operators).values({
    id,
    code,
    name: input.name.trim(),
    contactName: blankToNull(input.contactName),
    contactEmail: blankToNull(input.contactEmail),
    contactPhone: blankToNull(input.contactPhone),
    description: blankToNull(input.description),
    status: input.status ?? 'active',
  })
  await writeAudit(ctx, 'operator.create', 'operator', id, { code, name: input.name.trim() })
  return getOperator(id)
}

/**
 * 更新运营商字段并写入审计日志。
 *
 * @param id 运营商 ID
 * @param input 待更新字段
 * @param ctx 管理端操作上下文
 * @returns 更新后的运营商
 * @throws 运营商不存在或编码冲突时抛出对应 AppError
 */
export async function updateOperator(
  id: string,
  input: Partial<OperatorInput>,
  ctx: AdminContext,
): Promise<{ operator: PublicOperator }> {
  const existing = await getOperator(id)
  if (input.code !== undefined) {
    const code = input.code.trim()
    const [duplicate] = await db
      .select({ id: operators.id })
      .from(operators)
      .where(and(eq(operators.code, code), ne(operators.id, id)))
      .limit(1)
    if (duplicate) {
      throw conflict('运营商编码已存在', 'OPERATOR_CODE_TAKEN')
    }
  }

  await db
    .update(operators)
    .set({
      ...(input.code !== undefined ? { code: input.code.trim() } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.contactName !== undefined ? { contactName: blankToNull(input.contactName) } : {}),
      ...(input.contactEmail !== undefined
        ? { contactEmail: blankToNull(input.contactEmail) }
        : {}),
      ...(input.contactPhone !== undefined
        ? { contactPhone: blankToNull(input.contactPhone) }
        : {}),
      ...(input.description !== undefined ? { description: blankToNull(input.description) } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    })
    .where(eq(operators.id, id))
  await writeAudit(ctx, 'operator.update', 'operator', id, {
    from: existing.operator.name,
    changed: Object.keys(input),
  })
  return getOperator(id)
}

/**
 * 删除运营商；关联的 Hola 用户保留但解除运营商归属。
 *
 * @param id 运营商 ID
 * @param ctx 管理端操作上下文
 * @throws 运营商不存在时抛出 404 OPERATOR_NOT_FOUND
 */
export async function deleteOperator(id: string, ctx: AdminContext): Promise<void> {
  const existing = await getOperator(id)
  await db.delete(operators).where(eq(operators.id, id))
  await writeAudit(ctx, 'operator.delete', 'operator', id, {
    code: existing.operator.code,
    name: existing.operator.name,
  })
}
