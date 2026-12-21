/**
 * @name audit.service.ts
 * @description Server servers/widgets/manager/audit.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, count, desc, like } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { auditLogs } from '@common/database/schema.js'
import {
  offsetOf,
  type AdminContext,
  type PageQuery,
  type Paginated,
} from '@widget/manager/shared.js'

export interface AuditItem {
  id: string
  actorKind: string
  actorId: string | null
  action: string
  targetKind: string | null
  targetId: string | null
  metadata: Record<string, unknown> | null
  ip: string | null
  createdAt: string
}

export async function listAuditLogs(
  query: PageQuery & { action?: string },
): Promise<Paginated<AuditItem>> {
  const conditions = []
  if (query.action !== undefined && query.action.length > 0) {
    conditions.push(like(auditLogs.action, `${query.action}%`))
  }
  const where = conditions.length === 0 ? undefined : and(...conditions)

  const rows = await db
    .select()
    .from(auditLogs)
    .where(where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(query.pageSize)
    .offset(offsetOf(query))
  const counted = await db.select({ value: count() }).from(auditLogs).where(where)

  return {
    items: rows.map((row) => ({
      id: row.id,
      actorKind: row.actorKind,
      actorId: row.actorId,
      action: row.action,
      targetKind: row.targetKind,
      targetId: row.targetId,
      metadata: row.metadata,
      ip: row.ip,
      createdAt: row.createdAt.toISOString(),
    })),
    total: Number(counted[0]?.value ?? 0),
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function writeAudit(
  ctx: AdminContext,
  action: string,
  targetKind: string,
  targetId: string,
  metadata: Record<string, unknown>,
) {
  await db.insert(auditLogs).values({
    id: randomUUID(),
    actorKind: 'manager',
    actorId: ctx.actorId ?? null,
    action,
    targetKind,
    targetId,
    metadata,
    ip: ctx.ip ?? null,
  })
}
