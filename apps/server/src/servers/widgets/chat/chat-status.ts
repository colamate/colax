/**
 * @name chat-status.ts
 * @description 会话运行时状态：空闲、正在生成、最近一次运行失败。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, desc, inArray } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessionEvents } from '@common/database/schema.js'
import { isTimeoutFailure, type ChatErrorCopy } from '@widget/chat/chat-errors.js'

/** 会话运行时状态：空闲、正在生成、最近一次运行失败。 */
export type SessionRuntimeState = 'idle' | 'running' | 'error'

/** 会话列表与详情共享的运行时信息。 */
export interface SessionRuntimeInfo {
  readonly runtimeState: SessionRuntimeState
  readonly lastError: string | null
}

const running = new Set<string>()
const failures = new Map<string, ChatErrorCopy>()

/** 标记会话是否正在生成。 */
export function markSessionRunning(sessionId: string, value: boolean): void {
  if (value) running.add(sessionId)
  else running.delete(sessionId)
}

/**
 * 进程内是否已有该会话的回合在运行。
 *
 * 在写入实时快照之前用它拦住并发提交：否则被拒绝的请求会覆盖
 * 正在运行回合的快照，前端轮询就会读到错误的“正在启动”。
 *
 * @param sessionId 会话 id
 * @returns 正在生成返回 true
 */
export function isSessionRunning(sessionId: string): boolean {
  return running.has(sessionId)
}

/** 记录本轮失败，供列表立即显示异常；持久化由 chat/error 事件负责。 */
export function markSessionError(sessionId: string, error: ChatErrorCopy): void {
  failures.set(sessionId, error)
}

/** 清除内存中的失败标记（新一轮开始、正常结束或用户停止）。 */
export function clearSessionError(sessionId: string): void {
  failures.delete(sessionId)
}

/**
 * 读取进程内状态；没有内存状态时返回 null，交给持久事件判断。
 *
 * @param sessionId 会话 id
 * @returns 运行中 / 失败，或 null
 */
export function memoryRuntime(sessionId: string): SessionRuntimeInfo | null {
  if (running.has(sessionId)) return { runtimeState: 'running', lastError: null }
  const failure = failures.get(sessionId)
  return failure === undefined ? null : { runtimeState: 'error', lastError: failure.message }
}

type EventRow = {
  sessionId: string
  type: string
  payload: Record<string, unknown>
}

/**
 * 由最新事件推断跨重启状态：
 * - chat/error → 异常；
 * - chat/assistant 或 chat/stop → 空闲；
 * - 其他 chat/* → 上次运行被中断，按异常展示。
 *
 * @param latest 该会话最新的一条关键事件
 * @param memory 进程内状态，优先于持久事件
 * @returns 运行时信息
 */
export function runtimeInfoFromLatest(
  latest: Pick<EventRow, 'type' | 'payload'> | undefined,
  memory: SessionRuntimeInfo | null,
): SessionRuntimeInfo {
  if (memory !== null) return memory
  if (latest === undefined) return { runtimeState: 'idle', lastError: null }
  if (latest.type === 'chat/assistant' || latest.type === 'chat/stop') {
    return { runtimeState: 'idle', lastError: null }
  }
  if (latest.type === 'chat/error') {
    // 空闲超时属于可继续的暂停态：列表不展示红色“异常”，由轮次卡片提供“继续”入口。
    if (isTimeoutFailure(latest.payload)) {
      return { runtimeState: 'idle', lastError: null }
    }
    const message = latest.payload.message
    return {
      runtimeState: 'error',
      lastError: typeof message === 'string' && message !== '' ? message : '运行异常',
    }
  }
  return {
    runtimeState: 'error',
    lastError: '上次运行未正常结束，请重新发送消息',
  }
}

/**
 * 批量解析会话运行时信息；列表与详情共用，避免各自查询。
 *
 * @param sessionIds 会话 id
 * @returns 以 id 为键的运行时信息
 */
export async function runtimeInfoFor(
  sessionIds: readonly string[],
): Promise<Map<string, SessionRuntimeInfo>> {
  const ids = [...new Set(sessionIds)]
  const result = new Map<string, SessionRuntimeInfo>()
  if (ids.length === 0) return result

  const rows = await db
    .select({
      sessionId: holaSessionEvents.sessionId,
      type: holaSessionEvents.type,
      payload: holaSessionEvents.payload,
    })
    .from(holaSessionEvents)
    .where(
      and(
        inArray(holaSessionEvents.sessionId, ids),
        inArray(holaSessionEvents.type, [
          'chat/error',
          'chat/assistant',
          'chat/stop',
          'chat/user',
          'chat/tool-call',
          'chat/tool-result',
          'chat/reasoning',
        ]),
      ),
    )
    .orderBy(desc(holaSessionEvents.seq))

  // seq 按会话递增；全局倒序时每个会话第一次出现的就是它的最新事件。
  const latest = new Map<string, Pick<EventRow, 'type' | 'payload'>>()
  for (const row of rows) {
    if (!latest.has(row.sessionId)) {
      latest.set(row.sessionId, { type: row.type, payload: row.payload })
    }
  }

  for (const id of ids) {
    result.set(id, runtimeInfoFromLatest(latest.get(id), memoryRuntime(id)))
  }
  return result
}

/**
 * 给会话投影补上运行时状态，供 `/sessions` 与 `/sessions/:id` 直接返回。
 *
 * @param sessions 已通过 owner 校验的会话
 * @returns 带 runtimeState / lastError 的会话
 */
export async function decorateSessionRuntime<T extends { id: string }>(
  sessions: readonly T[],
): Promise<Array<T & SessionRuntimeInfo>> {
  const info = await runtimeInfoFor(sessions.map((session) => session.id))
  return sessions.map((session) => ({
    ...session,
    ...(info.get(session.id) ?? { runtimeState: 'idle', lastError: null }),
  }))
}
