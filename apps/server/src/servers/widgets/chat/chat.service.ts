/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/**
 * Hola 内嵌 AI 对话的编排层。
 *
 * 运行时进程与模型路由见 `chat.runtime.ts` / `chat.route.ts`；
 * 本文件只负责消息历史读取与单轮对话的流式编排。
 */
import { and, desc, eq, inArray, lt } from 'drizzle-orm'

import { env } from '../../common/libs/env.js'
import { friendlyChatError } from './chat-errors.js'
import { clearLiveActivity, recordLiveFrame } from './chat-live.js'
import {
  clearSessionError,
  isSessionRunning,
  markSessionError,
  markSessionRunning,
} from './chat-status.js'
import { db } from '../../common/database/client.js'
import { holaSessionEvents } from '../../common/database/schema.js'
import { badRequest, conflict } from '../../common/libs/app-error.js'
import { appendEvent } from '../session/session.service.js'
import { ensureRuntime } from './chat.runtime.js'
import { suggestSessionTitle } from './title.service.js'
import type { ChatFrame, ChatMessage, ChatNotice, ChatUsage, SessionLike } from './chat.types.js'

export {
  startChatRuntimeSweeper,
  stopChatRuntime,
  stopChatRuntimes,
  stopChatSessions,
} from './chat.runtime.js'
export type { ChatFrame, ChatMessage, ChatTool } from './chat.types.js'

/** 历史消息分页结果；nextCursor 是最早一条消息的事件 id，用于向前翻页。 */
export interface ChatHistoryPage {
  messages: ChatMessage[]
  hasMore: boolean
  nextCursor: number | null
}

const CHAT_EVENT_TYPES = [
  'chat/user',
  'chat/assistant',
  'chat/reasoning',
  'chat/tool-call',
  'chat/tool-result',
  'chat/stop',
  // 失败原因必须随历史返回，否则刷新后只剩一个空白轮次。
  'chat/error',
  'chat/notice',
] as const

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function str(data: Record<string, unknown>, key: string): string {
  const value = data[key]
  return typeof value === 'string' ? value : ''
}

/** 将 DSH 的命令/压缩/审批/子代理事件投影为可展示的语义卡片。 */
export function noticeFromEvent(type: string, rawData: unknown): ChatNotice | null {
  const data = asRecord(rawData)
  if (type === 'command/run') {
    const name = str(data, 'name')
    return {
      kind: 'command',
      status: 'running',
      title: name === '' ? '执行命令' : `/${name}`,
      detail: str(data, 'args') || undefined,
    }
  }
  if (type === 'command/done') {
    const kind = str(data, 'kind')
    return {
      kind: 'command',
      status: kind === 'error' ? 'error' : 'done',
      title: '命令执行完成',
      detail: str(data, 'text') || undefined,
    }
  }
  if (type === 'compaction/start') {
    return { kind: 'compaction', status: 'running', title: '正在压缩上下文' }
  }
  if (type === 'compaction/end') {
    const error = asRecord(data.error)
    return {
      kind: 'compaction',
      status: Object.keys(error).length > 0 ? 'error' : 'done',
      title: Object.keys(error).length > 0 ? '上下文压缩失败' : '上下文已压缩',
      detail: str(error, 'message') || undefined,
    }
  }
  if (type === 'approval/asked') {
    const toolName = str(data, 'toolName')
    return {
      kind: 'approval',
      status: 'running',
      title: `等待审批：${toolName === '' ? '工具调用' : toolName}`,
      detail: str(data, 'reason') || undefined,
    }
  }
  if (type === 'approval/decided') {
    return {
      kind: 'approval',
      status: 'done',
      title: '审批已处理',
      detail: str(data, 'outcome') || undefined,
    }
  }
  if (type === 'subagent/descriptor') {
    const name = str(data, 'name') || str(data, 'label') || str(data, 'description')
    return {
      kind: 'subagent',
      status: 'running',
      title: name === '' ? '子代理运行中' : `子代理：${name}`,
    }
  }
  if (type === 'subagent/settled') {
    return {
      kind: 'subagent',
      status: 'done',
      title: '子代理已结束',
      detail: str(data, 'outcome') || undefined,
    }
  }
  return null
}

/**
 * 将顶层 `subagent.started` / `subagent.finished` 通知映射为语义卡片。
 *
 * @param method JSON-RPC 通知方法名
 * @param rawParams 通知参数
 * @param rootSessionId 当前流所属的根会话 id；只接受委派给本会话的通知
 * @returns 卡片内容；无关或参数不全时返回 null
 */
export function subagentNotice(
  method: string,
  rawParams: unknown,
  rootSessionId: string,
): ChatNotice | null {
  const params = asRecord(rawParams)
  if (str(params, 'parentSessionId') !== rootSessionId) return null
  const child = str(params, 'childSessionId')
  if (method === 'subagent.started') {
    return {
      kind: 'subagent',
      status: 'running',
      title: '子代理运行中',
      detail: child === '' ? undefined : `会话 ${child.slice(0, 8)}`,
    }
  }
  if (method === 'subagent.finished') {
    const failed = str(params, 'status') === 'error'
    const provider = str(params, 'provider')
    const stopReason = str(params, 'stopReason')
    const detail = [provider, stopReason].filter((item) => item !== '').join(' · ')
    return {
      kind: 'subagent',
      status: failed ? 'error' : 'done',
      title: failed ? '子代理运行失败' : '子代理已结束',
      ...(detail === '' ? {} : { detail }),
    }
  }
  return null
}

function readUsage(value: unknown): ChatUsage | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const raw = value as Record<string, unknown>
  const input = raw.inputTokens
  const output = raw.outputTokens
  const total = raw.totalTokens
  if (
    typeof input !== 'number' ||
    typeof output !== 'number' ||
    typeof total !== 'number' ||
    !Number.isFinite(input) ||
    !Number.isFinite(output) ||
    !Number.isFinite(total)
  ) {
    return undefined
  }
  const cacheRead = raw.cacheReadTokens
  const cacheWrite = raw.cacheWriteTokens
  return {
    inputTokens: input,
    outputTokens: output,
    totalTokens: total,
    ...(typeof cacheRead === 'number' && Number.isFinite(cacheRead)
      ? { cacheReadTokens: cacheRead }
      : {}),
    ...(typeof cacheWrite === 'number' && Number.isFinite(cacheWrite)
      ? { cacheWriteTokens: cacheWrite }
      : {}),
  }
}

/**
 * 读取持久化对话消息，支持按事件 id 向前分页。
 *
 * @param ownerId 会话归属用户（仅用于审计语义，事件按 sessionId 查询）
 * @param session 会话投影
 * @param options.before 只返回 id 小于该事件 id 的更早消息
 * @param options.limit 单页最大消息事件数；默认 50，最大 200
 * @returns 按时间升序排列的一页消息、是否还有更早消息与下一页游标
 */
export async function listChatMessages(
  ownerId: string,
  session: SessionLike,
  options: { before?: number; limit?: number } = {},
): Promise<ChatHistoryPage> {
  void ownerId
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const conditions = [
    eq(holaSessionEvents.sessionId, session.id),
    inArray(holaSessionEvents.type, [...CHAT_EVENT_TYPES]),
  ]
  if (options.before !== undefined) {
    conditions.push(lt(holaSessionEvents.id, options.before))
  }
  // 先按 id 倒序多取一条判断是否还有更早页，再反转为正序整理成消息。
  const rows = await db
    .select()
    .from(holaSessionEvents)
    .where(and(...conditions))
    .orderBy(desc(holaSessionEvents.id))
    .limit(limit + 1)
  const hasMore = rows.length > limit
  const pageRows = (hasMore ? rows.slice(0, limit) : rows).toReversed()
  const messages = buildChatMessages(pageRows)

  return {
    messages,
    hasMore,
    nextCursor: hasMore ? (pageRows[0]?.id ?? null) : null,
  }
}

function buildChatMessages(
  rows: ReadonlyArray<typeof holaSessionEvents.$inferSelect>,
): ChatMessage[] {
  const messages: ChatMessage[] = []
  for (const row of rows) {
    if (row.type === 'chat/tool-result') {
      const callId = typeof row.payload.callId === 'string' ? row.payload.callId : ''
      let target: ChatMessage | undefined
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const item = messages[index]
        if (item?.role === 'tool' && item.tool?.callId === callId) {
          target = item
          break
        }
      }
      if (target !== undefined && target.tool !== undefined) {
        target.tool = {
          ...target.tool,
          output: typeof row.payload.output === 'string' ? row.payload.output : '',
          isError: row.payload.isError === true,
          status: row.payload.isError === true ? 'error' : 'done',
          finishedAt: row.createdAt.toISOString(),
        }
      }
      continue
    }
    if (row.type === 'chat/tool-call') {
      const callId = typeof row.payload.callId === 'string' ? row.payload.callId : ''
      const name = typeof row.payload.name === 'string' ? row.payload.name : '工具'
      messages.push({
        id: row.id,
        role: 'tool',
        text: name,
        createdAt: row.createdAt.toISOString(),
        tool: {
          callId,
          name,
          arguments: typeof row.payload.arguments === 'string' ? row.payload.arguments : '',
          status: 'running',
        },
      })
      continue
    }
    if (row.type === 'chat/stop') {
      messages.push({
        id: row.id,
        role: 'stopped',
        text: '已停止生成',
        createdAt: row.createdAt.toISOString(),
      })
      continue
    }
    if (row.type === 'chat/error') {
      const message = typeof row.payload.message === 'string' ? row.payload.message : ''
      messages.push({
        id: row.id,
        role: 'error',
        text: message === '' ? '本轮运行失败' : message,
        createdAt: row.createdAt.toISOString(),
      })
      continue
    }
    if (row.type === 'chat/notice') {
      const notice = row.payload as unknown as ChatNotice
      messages.push({
        id: row.id,
        role: 'notice',
        text: typeof notice.title === 'string' ? notice.title : '',
        createdAt: row.createdAt.toISOString(),
        notice,
      })
      continue
    }
    const model =
      row.type === 'chat/assistant' && typeof row.payload.model === 'string'
        ? row.payload.model
        : ''
    const usage = row.type === 'chat/assistant' ? readUsage(row.payload.usage) : undefined
    messages.push({
      id: row.id,
      role:
        row.type === 'chat/user'
          ? 'user'
          : row.type === 'chat/reasoning'
            ? 'reasoning'
            : 'assistant',
      text: typeof row.payload.text === 'string' ? row.payload.text : '',
      createdAt: row.createdAt.toISOString(),
      ...(model === '' ? {} : { model }),
      ...(usage === undefined ? {} : { usage }),
    })
  }
  return messages
}

interface ContentBlock {
  type?: string
  text?: string
  id?: string
  name?: string
  arguments?: string
}

function eventBlocks(event: Record<string, unknown>): ContentBlock[] {
  const data = event.data as { message?: { content?: unknown[] } } | undefined
  const blocks = data?.message?.content
  return Array.isArray(blocks)
    ? blocks.filter((block): block is ContentBlock => typeof block === 'object' && block !== null)
    : []
}

function textOfBlocks(blocks: readonly ContentBlock[]): string {
  return blocks
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text ?? '')
    .join('')
}

/**
 * 发送一轮用户消息并流式转发模型输出。
 * Harness 回合结束后 resolve；进入流式阶段后不再抛错，错误通过 `error` 帧传递。
 *
 * @param ownerId 会话归属用户
 * @param session 会话投影
 * @param text 用户输入
 * @param emit SSE 帧回调
 * @param options.appendUser 是否先落库用户消息（regenerate 时为 false）
 * @throws {AppError} 消息为空或会话正忙时抛出
 */
export async function streamChat(
  ownerId: string,
  session: SessionLike,
  text: string,
  emit: (frame: ChatFrame) => void,
  options: { appendUser?: boolean } = {},
): Promise<void> {
  const trimmed = text.trim()
  if (trimmed === '') {
    throw badRequest('消息不能为空', 'CHAT_EMPTY_MESSAGE')
  }
  // 并发提交先拒绝，避免 reject 的 starting 帧覆盖正在运行回合的实时快照。
  if (isSessionRunning(session.id)) {
    throw conflict('该会话正在回复，请稍后再发', 'CHAT_BUSY')
  }
  // 所有帧同时写入实时快照：前端断开 SSE 后仍能轮询到进度。
  const send = (frame: ChatFrame): void => {
    recordLiveFrame(session.id, frame)
    emit(frame)
  }
  send({ type: 'status', status: 'starting' })
  const runtime = await ensureRuntime(ownerId, session)
  const responseModel = runtime.model
  if (runtime.busy) {
    throw conflict('该会话正在回复，请稍后再发', 'CHAT_BUSY')
  }
  runtime.busy = true
  runtime.lastUsed = Date.now()
  markSessionRunning(session.id, true)
  clearSessionError(session.id)
  if (options.appendUser !== false) {
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
    // 标题生成是旁路增强：不阻塞首轮回复，失败静默回退首句标题；斜杠命令不生成标题。
    if (!trimmed.startsWith('/')) {
      void suggestSessionTitle(ownerId, session.id, trimmed, {
        providerKind: session.providerKind,
        model: session.model,
      }).catch(() => undefined)
    }
  }

  let settled = false
  let resolveTurn: (() => void) | undefined
  let rejectTurn: ((error: Error) => void) | undefined
  const turn = new Promise<void>((resolve, reject) => {
    resolveTurn = resolve
    rejectTurn = reject
  })
  void turn.catch(() => undefined)

  let persistQueue: Promise<unknown> = Promise.resolve()
  const persist = (type: string, payload: Record<string, unknown>): void => {
    persistQueue = persistQueue
      .then(() => appendEvent(ownerId, session.id, { type, payload }))
      .catch(() => undefined)
  }

  const finish = (): void => {
    if (!settled) {
      settled = true
      clearSessionError(session.id)
      resolveTurn?.()
    }
  }
  const fail = (message: string): void => {
    if (!settled) {
      settled = true
      const friendly = friendlyChatError(message)
      markSessionError(session.id, friendly)
      persist('chat/error', { ...friendly })
      send({ type: 'error', ...friendly })
      rejectTurn?.(new Error(message))
    }
  }

  let wasStopped = false
  const markStopped = (): void => {
    if (settled) {
      return
    }
    settled = true
    wasStopped = true
    clearSessionError(session.id)
    void appendEvent(ownerId, session.id, {
      type: 'chat/stop',
      payload: { reason: 'user' },
    }).catch(() => undefined)
    send({ type: 'stopped' })
    resolveTurn?.()
  }

  let resolveCommand: (() => void) | undefined
  const commandDone = new Promise<void>((resolve) => {
    resolveCommand = resolve
  })

  const offStream = runtime.onAssistantStream((payload) => {
    if (payload.sessionId !== session.id || payload.frame.type !== 'chunk') {
      return
    }
    const chunk = payload.frame.chunk
    if (chunk === undefined || typeof chunk.text !== 'string' || chunk.text === '') {
      return
    }
    if (chunk.type === 'text-delta') {
      send({ type: 'assistant-delta', text: chunk.text })
    } else if (chunk.type === 'reasoning-delta') {
      send({ type: 'reasoning-delta', text: chunk.text })
    }
  })

  const offNotification = runtime.onNotification((frame) => {
    if (frame.method === 'session.status') {
      const status = (frame.params as { status?: 'idle' | 'running' } | undefined)?.status
      if (status !== undefined) {
        send({ type: 'status', status })
      }
      return
    }
    if (frame.method === 'session.query.completed') {
      const params = frame.params as { sessionId?: string } | undefined
      if (params?.sessionId === session.id) resolveCommand?.()
      return
    }
    if (frame.method === 'subagent.started' || frame.method === 'subagent.finished') {
      const notice = subagentNotice(frame.method, frame.params, session.id)
      if (notice !== null) {
        persist('chat/notice', { ...notice })
        send({ type: 'notice', notice })
      }
      return
    }
    if (frame.method !== 'session.event') {
      return
    }
    const params = frame.params as
      { sessionId?: string; event?: Record<string, unknown> } | undefined
    if (params?.sessionId !== session.id || params.event === undefined) {
      return
    }
    const event = params.event
    const type = event.type
    if (type === 'assistant/message') {
      const blocks = eventBlocks(event)
      const reasoning = blocks
        .filter((block) => block.type === 'reasoning' && typeof block.text === 'string')
        .map((block) => block.text ?? '')
        .join('')
      if (reasoning !== '') {
        persist('chat/reasoning', { text: reasoning })
        send({ type: 'reasoning', text: reasoning })
      }
      const content = textOfBlocks(blocks)
      if (content !== '') {
        const rawUsage = (event.data as { usage?: unknown } | undefined)?.usage
        const usage = readUsage(rawUsage)
        persist('chat/assistant', {
          text: content,
          ...(responseModel === '' ? {} : { model: responseModel }),
          ...(usage === undefined ? {} : { usage }),
        })
        send({
          type: 'assistant',
          text: content,
          ...(responseModel === '' ? {} : { model: responseModel }),
          ...(usage === undefined ? {} : { usage }),
        })
      }
      for (const block of blocks) {
        if (
          block.type === 'tool-call' &&
          typeof block.id === 'string' &&
          typeof block.name === 'string'
        ) {
          const call = { callId: block.id, name: block.name, arguments: block.arguments ?? '' }
          persist('chat/tool-call', call)
          send({ type: 'tool-call', ...call })
        }
      }
      return
    }
    if (type === 'tool/result') {
      const data = event.data as
        | {
            message?: { content?: unknown[]; toolCallId?: string; isError?: boolean }
            error?: { reason?: string }
          }
        | undefined
      const callId = data?.message?.toolCallId
      if (typeof callId === 'string') {
        const output = textOfBlocks(eventBlocks(event))
        const isError = data?.message?.isError === true || data?.error !== undefined
        persist('chat/tool-result', { callId, output, isError })
        send({ type: 'tool-result', callId, output, isError })
      }
      return
    }
    if (type === 'turn/end') {
      const reason = event.data as
        { reason?: { kind?: string; error?: { message?: string } } } | undefined
      if (reason?.reason?.kind === 'error') {
        fail(reason.reason.error?.message ?? '模型调用失败')
      } else {
        finish()
      }
      return
    }
    const notice = noticeFromEvent(typeof type === 'string' ? type : '', event.data)
    if (notice !== null) {
      persist('chat/notice', { ...notice })
      send({ type: 'notice', notice })
    }
  })
  const offExit = runtime.onExit((message) => {
    if (runtime.stopped) {
      markStopped()
    } else {
      fail(message)
    }
  })

  let timer: NodeJS.Timeout | undefined
  try {
    const contentBlocks = [{ type: 'text', text: trimmed }]
    let waitFor: Promise<void> = turn
    if (trimmed.startsWith('/')) {
      // 斜杠输入走 DSH 原生命令入口；未识别的命令会回落为普通 prompt。
      const result = await runtime.request('session/query', {
        sessionId: session.id,
        contentBlocks,
      })
      if (
        typeof result === 'object' &&
        result !== null &&
        'kind' in result &&
        result.kind === 'command'
      ) {
        waitFor = commandDone
      }
    } else {
      await runtime.request('session/prompt', {
        sessionId: session.id,
        contentBlocks,
      })
    }
    const timeout = new Promise<void>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('模型响应超时，请稍后重试')),
        env.OPENBOT_CHAT_TIMEOUT_SECONDS * 1000,
      )
      timer.unref()
    })
    await Promise.race([waitFor, timeout])
    await persistQueue
    if (!wasStopped) {
      send({ type: 'done' })
    }
  } catch (caught) {
    const friendly = friendlyChatError(caught instanceof Error ? caught.message : '会话失败')
    markSessionError(session.id, friendly)
    persist('chat/error', { ...friendly })
    send({ type: 'error', ...friendly })
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
    offStream()
    offNotification()
    offExit()
    // 回合结束必须清空实时快照，避免前端轮询到过期的进度。
    clearLiveActivity(session.id)
    runtime.busy = false
    markSessionRunning(session.id, false)
    clearLiveActivity(session.id)
    runtime.lastUsed = Date.now()
  }
}

/**
 * 会话最后一条用户输入，供 regenerate 复用。
 *
 * @param sessionId 会话 id
 * @returns 最近一条 chat/user 文本；没有则 null
 */
export async function lastUserText(sessionId: string): Promise<string | null> {
  const [row] = await db
    .select()
    .from(holaSessionEvents)
    .where(and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.type, 'chat/user')))
    .orderBy(desc(holaSessionEvents.seq))
    .limit(1)
  return typeof row?.payload.text === 'string' ? row.payload.text : null
}
