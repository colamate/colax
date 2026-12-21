/**
 * @name chat.questions.ts
 * @description 单个问题的选项。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

/** 单个问题的选项。 */
export interface QuestionOption {
  readonly label: string
  readonly value: string
  readonly description?: string
}

/** 一个问题条目。 */
export interface QuestionItem {
  readonly id: string
  readonly question: string
  readonly header?: string
  readonly options: readonly QuestionOption[]
  readonly multiSelect: boolean
}

/** 等待用户回答的问题（可序列化给浏览器）。 */
export interface PendingQuestionInfo {
  readonly id: string
  readonly sessionId: string
  readonly requestId: string
  readonly items: readonly QuestionItem[]
  readonly toolCallId?: string
  readonly createdAt: number
  readonly timeoutAt: number
  readonly expired: boolean
}

/** 用户对单个问题的回答。 */
export interface QuestionAnswer {
  readonly questionId: string
  readonly selected: readonly string[]
  readonly text?: string
  readonly skipped?: boolean
}

/** Host 原始提问参数投影。 */
export interface ParsedQuestionRequest {
  readonly requestId: string
  readonly items: readonly QuestionItem[]
  readonly toolCallId?: string
  readonly timeoutMs: number
}

export type QuestionEvent =
  | { readonly type: 'question-requested'; readonly question: PendingQuestionInfo }
  | { readonly type: 'question-updated'; readonly question: PendingQuestionInfo }
  | {
      readonly type: 'question-resolved'
      readonly questionId: string
      readonly answers: readonly QuestionAnswer[]
      readonly late: boolean
    }
  | { readonly type: 'question-expired'; readonly questionId: string }

/** Host 等待回答的默认时长；超时后放行 Host，但卡片仍保留供用户补答。 */
export const QUESTION_TIMEOUT_MS = 120_000
/** 用户点击「再给我一点时间」时的续期时长。 */
export const QUESTION_HOLD_MS = 120_000

interface PendingQuestionRecord {
  info: PendingQuestionInfo
  timer: NodeJS.Timeout | undefined
  readonly resolve: (result: {
    readonly cancelled: boolean
    readonly timedOut?: boolean
    readonly answers?: readonly QuestionAnswer[]
  }) => void
}

const pending = new Map<string, Map<string, PendingQuestionRecord>>()
const listeners = new Map<string, Set<(event: QuestionEvent) => void>>()

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function textOf(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function parseOptions(raw: unknown): QuestionOption[] {
  if (!Array.isArray(raw)) return []
  const options: QuestionOption[] = []
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim() !== '') {
      options.push({ label: entry.trim(), value: entry.trim() })
      continue
    }
    const record = asRecord(entry)
    const label = textOf(record, ['label', 'title', 'text', 'value'])
    if (label === '') continue
    const value = textOf(record, ['value', 'id', 'label']) || label
    const description = textOf(record, ['description', 'detail'])
    options.push({ label, value, ...(description === '' ? {} : { description }) })
  }
  return options
}

function parseItems(params: Record<string, unknown>): QuestionItem[] {
  const rawQuestions = Array.isArray(params.questions) ? params.questions : null
  const sources: Array<Record<string, unknown>> =
    rawQuestions !== null ? rawQuestions.map((entry) => asRecord(entry)) : [params]
  const items: QuestionItem[] = []
  sources.forEach((source, index) => {
    const question = textOf(source, ['question', 'prompt', 'text', 'title', 'message'])
    if (question === '') return
    const id = textOf(source, ['id', 'questionId', 'key']) || `q${index + 1}`
    const header = textOf(source, ['header', 'title'])
    const options = parseOptions(source.options ?? source.choices)
    const multiSelect =
      source.multiSelect === true || source.multiple === true || source.type === 'multi-select'
    items.push({
      id,
      question,
      options,
      multiSelect,
      ...(header === '' || header === question ? {} : { header }),
    })
  })
  if (items.length === 0) {
    items.push({ id: 'q1', question: '请补充说明', options: [], multiSelect: false })
  }
  return items
}

/**
 * 解析 Host 的 `user-question/ask` 参数：兼容单问题与 `questions` 批量数组。
 *
 * @param rawParams JSON-RPC 请求参数
 */
export function parseQuestionRequest(rawParams: unknown): ParsedQuestionRequest {
  const params = asRecord(rawParams)
  const requestId = textOf(params, ['requestId', 'id', 'questionId', 'callId']) || randomUUID()
  const toolCallId =
    textOf(params, ['toolCallId', 'callId']) ||
    textOf(asRecord(params.tool), ['callId']) ||
    undefined
  const timeoutRaw = params.timeoutMs ?? params.timeout
  const timeoutMs =
    typeof timeoutRaw === 'number' && Number.isFinite(timeoutRaw) && timeoutRaw > 0
      ? Math.min(Math.max(timeoutRaw, 1000), 600_000)
      : QUESTION_TIMEOUT_MS
  return {
    requestId,
    items: parseItems(params),
    timeoutMs,
    ...(toolCallId === undefined ? {} : { toolCallId }),
  }
}

/** 订阅会话提问事件。 */
export function onQuestionEvent(
  sessionId: string,
  listener: (event: QuestionEvent) => void,
): () => void {
  const set = listeners.get(sessionId) ?? new Set<(event: QuestionEvent) => void>()
  set.add(listener)
  listeners.set(sessionId, set)
  return () => {
    set.delete(listener)
    if (set.size === 0) listeners.delete(sessionId)
  }
}

function emit(sessionId: string, event: QuestionEvent): void {
  const set = listeners.get(sessionId)
  if (set === undefined) return
  for (const listener of set) {
    try {
      listener(event)
    } catch {
      // 单个订阅者异常不影响其他监听者。
    }
  }
}

function scheduleTimeout(
  sessionId: string,
  record: PendingQuestionRecord,
  timeoutMs: number,
): void {
  if (record.timer !== undefined) clearTimeout(record.timer)
  const timer = setTimeout(() => expireQuestion(sessionId, record.info.id), timeoutMs)
  timer.unref()
  record.timer = timer
}

function expireQuestion(sessionId: string, questionId: string): void {
  const group = pending.get(sessionId)
  const record = group?.get(questionId)
  if (record === undefined || record.info.expired) return
  if (record.timer !== undefined) clearTimeout(record.timer)
  record.timer = undefined
  record.info = { ...record.info, expired: true }
  record.resolve({ cancelled: true, timedOut: true })
  emit(sessionId, { type: 'question-expired', questionId })
}

/**
 * 登记待回答提问并等待用户批量提交；超时后放行 Host 但保留卡片可补答。
 *
 * @param sessionId 会话 id
 * @param parsed 规范化后的 Host 提问
 * @returns Host JSON-RPC 应答载荷
 */
export function requestQuestion(
  sessionId: string,
  parsed: ParsedQuestionRequest,
): Promise<{
  readonly cancelled: boolean
  readonly timedOut?: boolean
  readonly answers?: readonly QuestionAnswer[]
}> {
  const id = `q_${randomUUID()}`
  const createdAt = Date.now()
  const info: PendingQuestionInfo = {
    id,
    sessionId,
    requestId: parsed.requestId,
    items: parsed.items,
    ...(parsed.toolCallId === undefined ? {} : { toolCallId: parsed.toolCallId }),
    createdAt,
    timeoutAt: createdAt + parsed.timeoutMs,
    expired: false,
  }
  return new Promise((resolve) => {
    const record: PendingQuestionRecord = { info, timer: undefined, resolve }
    const group = pending.get(sessionId) ?? new Map<string, PendingQuestionRecord>()
    group.set(id, record)
    pending.set(sessionId, group)
    scheduleTimeout(sessionId, record, parsed.timeoutMs)
    emit(sessionId, { type: 'question-requested', question: info })
  })
}

/**
 * 提交一批回答；过期问题仍可补答（仅记录事件，不再影响已继续的 Host 回合）。
 *
 * @returns 命中并处理返回提交信息；不存在返回 null
 */
export function answerQuestion(
  sessionId: string,
  questionId: string,
  answers: readonly QuestionAnswer[],
): { readonly expired: boolean; readonly answers: readonly QuestionAnswer[] } | null {
  const group = pending.get(sessionId)
  const record = group?.get(questionId)
  if (group === undefined || record === undefined) return null
  const late = record.info.expired
  if (record.timer !== undefined) clearTimeout(record.timer)
  record.timer = undefined
  group.delete(questionId)
  if (group.size === 0) pending.delete(sessionId)
  if (!late) {
    record.resolve({ cancelled: false, answers })
  }
  emit(sessionId, { type: 'question-resolved', questionId, answers, late })
  return { expired: late, answers }
}

/**
 * 延长未过期问题的等待时间，并广播更新后的截止时间。
 *
 * @returns 更新后的问题；不存在或已过期返回 null
 */
export function holdQuestion(sessionId: string, questionId: string): PendingQuestionInfo | null {
  const group = pending.get(sessionId)
  const record = group?.get(questionId)
  if (group === undefined || record === undefined || record.info.expired) return null
  const timeoutAt = Date.now() + QUESTION_HOLD_MS
  record.info = { ...record.info, timeoutAt }
  scheduleTimeout(sessionId, record, QUESTION_HOLD_MS)
  emit(sessionId, { type: 'question-updated', question: record.info })
  return record.info
}

/** 列出某会话当前卡片：含未过期与超时待补答的问题。 */
export function listPendingQuestions(sessionId: string): PendingQuestionInfo[] {
  const group = pending.get(sessionId)
  if (group === undefined) return []
  return [...group.values()]
    .map((record) => record.info)
    .toSorted((a, b) => a.createdAt - b.createdAt)
}

/** 回合结束/中断时清理运行中的提问：未过期的按取消应答，避免 Host 挂起。 */
export function cancelSessionQuestions(sessionId: string): void {
  const group = pending.get(sessionId)
  if (group === undefined) return
  for (const questionId of group.keys()) {
    const record = group.get(questionId)
    if (record === undefined) continue
    if (record.timer !== undefined) clearTimeout(record.timer)
    if (!record.info.expired) {
      record.resolve({ cancelled: true })
    }
    emit(sessionId, { type: 'question-resolved', questionId, answers: [], late: true })
  }
  pending.delete(sessionId)
}
