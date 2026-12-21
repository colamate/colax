/**
 * @name chat.approvals.ts
 * @description 审批决定：允许或拒绝工具调用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

/** 审批决定：允许或拒绝工具调用。 */
export type ApprovalDecision = 'approved' | 'rejected'
/** 审批结算来源：用户操作、超时自动拒绝或回合结束清理。 */
export type ApprovalResolutionSource = 'user' | 'timeout' | 'cancelled'

/** 等待用户处理的审批请求（可序列化给浏览器）。 */
export interface ApprovalRequestInfo {
  readonly id: string
  readonly sessionId: string
  readonly requestId: string
  readonly toolName: string
  readonly reason?: string
  readonly input?: string
  readonly createdAt: number
  readonly timeoutAt: number
}

/** 浏览器订阅的审批事件：发起与结算。 */
export type ApprovalEvent =
  | { readonly type: 'approval-requested'; readonly approval: ApprovalRequestInfo }
  | {
      readonly type: 'approval-resolved'
      readonly approvalId: string
      readonly decision: ApprovalDecision
      readonly source: ApprovalResolutionSource
    }

/** 来自 Host 的原始审批请求投影。 */
export interface ParsedApprovalRequest {
  readonly requestId: string
  readonly toolName: string
  readonly reason?: string
  readonly input?: string
}

interface PendingApproval {
  readonly info: ApprovalRequestInfo
  readonly timer: NodeJS.Timeout
  readonly resolve: (result: {
    readonly decision: ApprovalDecision
    readonly source: ApprovalResolutionSource
  }) => void
}

/** 默认等待用户审批的时长；超时后按 fail-closed 自动拒绝。 */
export const APPROVAL_TIMEOUT_MS = 120_000

const pending = new Map<string, Map<string, PendingApproval>>()
const listeners = new Map<string, Set<(event: ApprovalEvent) => void>>()

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function textOf(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function stringifyInput(record: Record<string, unknown>): string | undefined {
  for (const key of ['input', 'arguments', 'params', 'command']) {
    const value = record[key]
    if (value === undefined || value === null) continue
    if (typeof value === 'string') return value
    try {
      return JSON.stringify(value, null, 2)
    } catch {
      return String(value)
    }
  }
  return undefined
}

/**
 * 把 Host 的 `approval/request` 参数规范化为浏览器可展示的审批条目。
 * 字段名做多种兜底，避免不同 DSH 小版本字段差异导致审批卡空白。
 *
 * @param rawParams JSON-RPC 请求参数
 */
export function parseApprovalRequest(rawParams: unknown): ParsedApprovalRequest {
  const params = asRecord(rawParams)
  const nested = asRecord(params.tool ?? params.call ?? params.request)
  const merged = { ...nested, ...params }
  const requestId = textOf(merged, ['requestId', 'id', 'callId', 'approvalId']) || randomUUID()
  const toolName =
    textOf(merged, ['toolName', 'name', 'tool']) || textOf(nested, ['name']) || '工具调用'
  const reason = textOf(merged, ['reason', 'message', 'description']) || undefined
  const input = stringifyInput(merged)
  return {
    requestId,
    toolName,
    ...(reason === undefined ? {} : { reason }),
    ...(input === undefined ? {} : { input }),
  }
}

/** 订阅某会话的审批事件，返回取消订阅函数。 */
export function onApprovalEvent(
  sessionId: string,
  listener: (event: ApprovalEvent) => void,
): () => void {
  const set = listeners.get(sessionId) ?? new Set<(event: ApprovalEvent) => void>()
  set.add(listener)
  listeners.set(sessionId, set)
  return () => {
    set.delete(listener)
    if (set.size === 0) listeners.delete(sessionId)
  }
}

function emit(sessionId: string, event: ApprovalEvent): void {
  const set = listeners.get(sessionId)
  if (set === undefined) return
  for (const listener of set) {
    try {
      listener(event)
    } catch {
      // 单个订阅者异常不影响其他监听者与审批结算。
    }
  }
}

/**
 * 登记一条待审批请求并等待决定；超时后自动拒绝并发出结算事件。
 *
 * @param sessionId 会话 id
 * @param parsed 规范化后的 Host 请求
 * @param timeoutMs 超时毫秒数，默认 2 分钟
 * @returns 审批决定与来源
 */
export function requestApproval(
  sessionId: string,
  parsed: ParsedApprovalRequest,
  timeoutMs = APPROVAL_TIMEOUT_MS,
): Promise<{ decision: ApprovalDecision; source: ApprovalResolutionSource }> {
  const id = `apr_${randomUUID()}`
  const createdAt = Date.now()
  const info: ApprovalRequestInfo = {
    id,
    sessionId,
    requestId: parsed.requestId,
    toolName: parsed.toolName,
    ...(parsed.reason === undefined ? {} : { reason: parsed.reason }),
    ...(parsed.input === undefined ? {} : { input: parsed.input }),
    createdAt,
    timeoutAt: createdAt + timeoutMs,
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      settle(sessionId, id, 'rejected', 'timeout')
    }, timeoutMs)
    timer.unref()
    const group = pending.get(sessionId) ?? new Map<string, PendingApproval>()
    group.set(id, { info, timer, resolve })
    pending.set(sessionId, group)
    emit(sessionId, { type: 'approval-requested', approval: info })
  })
}

function settle(
  sessionId: string,
  approvalId: string,
  decision: ApprovalDecision,
  source: ApprovalResolutionSource,
): boolean {
  const group = pending.get(sessionId)
  const entry = group?.get(approvalId)
  if (group === undefined || entry === undefined) return false
  clearTimeout(entry.timer)
  group.delete(approvalId)
  if (group.size === 0) pending.delete(sessionId)
  entry.resolve({ decision, source })
  emit(sessionId, { type: 'approval-resolved', approvalId, decision, source })
  return true
}

/**
 * 提交用户决定；不存在或已处理时返回 false。
 *
 * @param sessionId 会话 id
 * @param approvalId 审批条目 id
 * @param decision 允许或拒绝
 */
export function resolveApproval(
  sessionId: string,
  approvalId: string,
  decision: ApprovalDecision,
): boolean {
  return settle(sessionId, approvalId, decision, 'user')
}

/** 列出某会话当前未决审批，按创建时间升序。 */
export function listPendingApprovals(sessionId: string): ApprovalRequestInfo[] {
  const group = pending.get(sessionId)
  if (group === undefined) return []
  return [...group.values()]
    .map((entry) => entry.info)
    .toSorted((a, b) => a.createdAt - b.createdAt)
}

/** 回合结束/中断时清理未决审批，按 fail-closed 拒绝并通知前端移除卡片。 */
export function cancelSessionApprovals(sessionId: string): void {
  const group = pending.get(sessionId)
  if (group === undefined) return
  for (const approvalId of group.keys()) {
    settle(sessionId, approvalId, 'rejected', 'cancelled')
  }
}
