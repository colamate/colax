/**
 * @name audit.ts
 * @description 审计日志的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 审计日志的 Request/Response 约束。 */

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

export interface AuditPageResponse {
  logs: AuditItem[]
  total: number
  page: number
  pageSize: number
}
