/**
 * @name chat.jobs.ts
 * @description 从会话事件中聚合后台任务（job_* / background_* 工具调用与结果）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, asc, eq, inArray } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import { holaSessionEvents } from '../../common/database/schema.js'

export type BackgroundJobStatus = 'running' | 'done' | 'error'

export interface BackgroundJob {
  readonly id: string
  readonly name: string
  readonly label?: string
  readonly status: BackgroundJobStatus
  readonly startedAt: string
  readonly finishedAt?: string
  readonly durationMs?: number
  readonly output?: string
}

interface JobEventRow {
  readonly type: string
  readonly payload: Record<string, unknown>
  readonly createdAt: Date
}

function jobLabel(args: string, name: string): string {
  try {
    const parsed = JSON.parse(args) as Record<string, unknown>
    for (const key of ['label', 'description', 'command', 'name']) {
      const value = parsed[key]
      if (typeof value === 'string' && value.trim() !== '') return value.trim()
    }
  } catch {
    // 非 JSON 参数忽略，回退工具名。
  }
  return name
}

/** 从会话事件中聚合后台任务（job_* / background_* 工具调用与结果）。 */
export function summarizeJobs(rows: readonly JobEventRow[]): BackgroundJob[] {
  const map = new Map<string, BackgroundJob>()
  for (const row of rows) {
    if (row.type === 'chat/tool-call') {
      const name = typeof row.payload.name === 'string' ? row.payload.name : ''
      if (!/job|background/i.test(name)) continue
      const callId = typeof row.payload.callId === 'string' ? row.payload.callId : ''
      if (callId === '') continue
      const args = typeof row.payload.arguments === 'string' ? row.payload.arguments : ''
      map.set(callId, {
        id: callId,
        name,
        label: jobLabel(args, name),
        status: 'running',
        startedAt: row.createdAt.toISOString(),
      })
      continue
    }
    if (row.type === 'chat/tool-result') {
      const callId = typeof row.payload.callId === 'string' ? row.payload.callId : ''
      const job = map.get(callId)
      if (job === undefined) continue
      const finishedAt = row.createdAt.toISOString()
      map.set(callId, {
        ...job,
        status: row.payload.isError === true ? 'error' : 'done',
        finishedAt,
        durationMs: Math.max(0, row.createdAt.getTime() - Date.parse(job.startedAt)),
        ...(typeof row.payload.output === 'string' && row.payload.output !== ''
          ? { output: row.payload.output }
          : {}),
      })
    }
  }
  return [...map.values()].toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/** 查询会话后台任务列表。 */
export async function listSessionJobs(sessionId: string): Promise<BackgroundJob[]> {
  const rows = await db
    .select({
      type: holaSessionEvents.type,
      payload: holaSessionEvents.payload,
      createdAt: holaSessionEvents.createdAt,
    })
    .from(holaSessionEvents)
    .where(
      and(
        eq(holaSessionEvents.sessionId, sessionId),
        inArray(holaSessionEvents.type, ['chat/tool-call', 'chat/tool-result']),
      ),
    )
    .orderBy(asc(holaSessionEvents.id))
  return summarizeJobs(rows)
}
