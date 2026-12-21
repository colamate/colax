/**
 * @name chat.subagents.ts
 * @description 把会话内的子代理 notice 事件按子会话 id 聚合为最新状态；
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, asc, eq } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import { holaSessionEvents } from '../../common/database/schema.js'

export type SubagentStatus = 'running' | 'done' | 'error'

export interface SubagentSummary {
  readonly id: string
  readonly title: string
  readonly status: SubagentStatus
  readonly detail?: string
  readonly updatedAt: string
}

interface NoticeRow {
  readonly id: number
  readonly payload: Record<string, unknown>
  readonly createdAt: Date
}

/**
 * 把会话内的子代理 notice 事件按子会话 id 聚合为最新状态；
 * 缺少 subagentId 的历史事件用事件 id 单独成项。
 */
export function summarizeSubagents(rows: readonly NoticeRow[]): SubagentSummary[] {
  const map = new Map<string, SubagentSummary>()
  for (const row of rows) {
    const payload = row.payload
    if (payload.kind !== 'subagent') continue
    const id =
      typeof payload.subagentId === 'string' && payload.subagentId !== ''
        ? payload.subagentId
        : `notice-${String(row.id)}`
    const status: SubagentStatus =
      payload.status === 'running' ? 'running' : payload.status === 'error' ? 'error' : 'done'
    const previous = map.get(id)
    const title =
      typeof payload.title === 'string' && payload.title !== '' ? payload.title : '子代理'
    const detail =
      typeof payload.detail === 'string' && payload.detail !== ''
        ? payload.detail
        : previous?.detail
    map.set(id, {
      id,
      title,
      status,
      ...(detail === undefined ? {} : { detail }),
      updatedAt: row.createdAt.toISOString(),
    })
  }
  return [...map.values()].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** 查询会话子代理活动列表。 */
export async function listSessionSubagents(sessionId: string): Promise<SubagentSummary[]> {
  const rows = await db
    .select({
      id: holaSessionEvents.id,
      payload: holaSessionEvents.payload,
      createdAt: holaSessionEvents.createdAt,
    })
    .from(holaSessionEvents)
    .where(
      and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.type, 'chat/notice')),
    )
    .orderBy(asc(holaSessionEvents.id))
  return summarizeSubagents(rows)
}
