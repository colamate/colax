/**
 * @name hub.audit.ts
 * @description Hub 写操作的统一审计入口，写入 core_audit_logs。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { db } from '@common/database/client.js'
import { auditLogs } from '@common/database/schema.js'

/** 写一条 Hub 审计日志；失败不应吞掉原始业务异常，由调用方决定传播策略。 */
export async function writeHubAudit(input: {
  actorKind: 'user' | 'manager'
  actorId: string
  action: string
  targetKind: string
  targetId: string
  metadata?: Record<string, unknown>
  ip?: string | null
}): Promise<void> {
  await db.insert(auditLogs).values({
    id: randomUUID(),
    actorKind: input.actorKind,
    actorId: input.actorId,
    action: input.action,
    targetKind: input.targetKind,
    targetId: input.targetId,
    metadata: input.metadata ?? {},
    ip: input.ip ?? null,
  })
}
