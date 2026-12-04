/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/**
 * Hola 内嵌 AI 对话，底层由 DeepSeek Harness SDK 运行时驱动。
 *
 * 对话 UI 归 Hola；本服务为每个产品会话持有一个 `dsh --profile sdk` 子进程，
 * 把换行分帧的 JSON-RPC 转成 SSE 事件流。产品会话 id 同时作为 SDK 会话 id，
 * 运行时可据此 `session/resume` 恢复历史。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import readline, { type Interface } from 'node:readline'

import { and, asc, desc, eq, inArray } from 'drizzle-orm'

import { env } from '../../config/env.js'
import { db } from '../../db/client.js'
import { holaSessionEvents } from '../../db/schema.js'
import { badRequest, conflict } from '../../lib/app-error.js'
import { prepareHome, repoRoot } from '../host/host.service.js'
import { resolveChatProvider } from '../openbot/providers/providers.service.js'
import { appendEvent } from '../session/session.service.js'

/** Tool invocation attached to a persisted chat entry. */
export interface ChatTool {
  callId: string
  name: string
  arguments: string
  output?: string
  isError?: boolean
  status: 'running' | 'done' | 'error'
}

/** One persisted chat bubble / reasoning block / tool card. */
export interface ChatMessage {
  id: number
  role: 'user' | 'assistant' | 'reasoning' | 'tool' | 'stopped'
  text: string
  createdAt: string
  tool?: ChatTool
}

/** Frames the SSE route forwards to the browser. */
export type ChatFrame =
  | { type: 'status'; status: 'starting' | 'running' | 'idle' }
  | { type: 'assistant'; text: string }
  | { type: 'reasoning'; text: string }
  | { type: 'tool-call'; callId: string; name: string; arguments: string }
  | { type: 'tool-result'; callId: string; output: string; isError: boolean }
  | { type: 'error'; message: string }
  | { type: 'stopped' }
  | { type: 'done' }

interface SessionLike {
  id: string
  workspaceDir: string | null
  providerKind: string | null
  model: string | null
}

interface RpcFrame {
  id?: number
  method?: string
  params?: Record<string, unknown>
  result?: unknown
  error?: { code?: number; message?: string }
}

interface Pending {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

type NotificationHandler = (frame: RpcFrame) => void

const MAX_RUNTIME_SECONDS = 15 * 60
const MAX_RUNTIMES = 4
const runtimes = new Map<string, SdkRuntime>()

class SdkRuntime {
  readonly sessionId: string
  readonly userId: string
  private readonly child: ChildProcess
  private readonly lines: Interface
  private seq = 0
  private readonly pending = new Map<number, Pending>()
  private readonly handlers = new Set<NotificationHandler>()
  private readonly exitHandlers = new Set<(message: string) => void>()
  private ready = false
  stopped = false
  cwd = ''
  /** 当前运行时绑定的模型路由；变化时必须重启，cwd 与模型都在启动时固定。 */
  routeKey = ''
  private starting: Promise<void> | undefined
  busy = false
  lastUsed = Date.now()

  constructor(sessionId: string, userId: string, child: ChildProcess) {
    this.sessionId = sessionId
    this.userId = userId
    this.child = child
    this.lines = readline.createInterface({ input: child.stdout! })
    this.lines.on('line', (line) => this.handleLine(line))
    child.stderr?.on('data', (chunk: Buffer) => {
      console.error(`[openbot-chat ${sessionId.slice(0, 8)}] ${chunk.toString().trim()}`)
    })
    child.once('exit', (code, signal) => {
      const message = `Harness SDK 退出（code=${String(code)}, signal=${String(signal)}）`
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer)
        pending.reject(new Error(message))
      }
      this.pending.clear()
      for (const handler of this.exitHandlers) {
        handler(message)
      }
      if (runtimes.get(sessionId) === this) {
        runtimes.delete(sessionId)
      }
    })
  }

  private handleLine(line: string): void {
    let frame: RpcFrame
    try {
      frame = JSON.parse(line) as RpcFrame
    } catch {
      return
    }

    if (frame.id !== undefined && frame.method !== undefined) {
      // Server-to-client 请求要立即响应：审批拒绝、提问取消，避免无 UI 时整轮挂死。
      const result =
        frame.method === 'approval/request'
          ? { outcome: 'rejected' }
          : frame.method === 'user-question/ask'
            ? { cancelled: true }
            : {}
      this.write({ jsonrpc: '2.0', id: frame.id, result })
      return
    }
    if (frame.id !== undefined) {
      const pending = this.pending.get(frame.id)
      if (pending === undefined) {
        return
      }
      this.pending.delete(frame.id)
      clearTimeout(pending.timer)
      if (frame.error !== undefined) {
        pending.reject(new Error(frame.error.message ?? 'Harness SDK request failed'))
      } else {
        pending.resolve(frame.result)
      }
      return
    }
    if (frame.method !== undefined) {
      for (const handler of this.handlers) {
        handler(frame)
      }
    }
  }

  private write(frame: Record<string, unknown>): void {
    this.child.stdin?.write(`${JSON.stringify(frame)}\n`)
  }

  request(method: string, params: Record<string, unknown>, timeoutMs = 30_000): Promise<unknown> {
    if (!this.child.stdin?.writable) {
      return Promise.reject(new Error('Harness SDK 未在运行'))
    }
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Harness SDK 请求超时：${method}`))
      }, timeoutMs)
      timer.unref()
      this.pending.set(id, { resolve, reject, timer })
      this.write({ jsonrpc: '2.0', id, method, params })
    })
  }

  onNotification(handler: NotificationHandler): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  onExit(handler: (message: string) => void): () => void {
    this.exitHandlers.add(handler)
    return () => this.exitHandlers.delete(handler)
  }

  async start(cwd: string, hasHistory: boolean, route: ChatRoute): Promise<void> {
    if (this.ready) {
      return
    }
    if (this.starting !== undefined) {
      return this.starting
    }
    this.cwd = cwd
    this.starting = (async () => {
      await this.request(
        'initialize',
        {
          cwd,
          provider: route.provider,
          model: route.model,
          approvalRequests: true,
        },
        60_000,
      )
      if (hasHistory) {
        // 上次运行时可能已持久化对话；resume 只是尽力而为，日志缺失时直接开新会话。
        await this.request('session/resume', { sessionId: this.sessionId }).catch(() => undefined)
      }
      this.routeKey = chatRouteKey(route)
      this.ready = true
    })()
    try {
      await this.starting
    } finally {
      this.starting = undefined
    }
  }

  close(): void {
    this.child.kill('SIGTERM')
  }

  /** Abort the current turn; the exit handler turns this into a normal stop. */
  stop(): void {
    this.stopped = true
    this.child.kill('SIGTERM')
  }
}

/**
 * 单个聊天运行时使用的模型路由。
 * Hola 设置里的供应商优先；没有配置时回退到部署级 `OPENBOT_CHAT_*`。
 */
interface ChatRoute {
  provider: string
  model: string
  baseUrl: string
  apiKeyEnv: string
  apiKey: string
  contextWindow: number
  maxOutput: number | null
  reasoning: boolean
  /** 由 profile 自带路由时为 `undefined`，否则指向临时 patch 文件。 */
  patch?: string
}

async function resolveChatRoute(
  ownerId: string,
  home: string,
  session: SessionLike,
): Promise<ChatRoute> {
  const configured = await resolveChatProvider(
    ownerId,
    session.providerKind === null
      ? undefined
      : (session.providerKind as 'openai' | 'anthropic' | 'deepseek' | 'custom'),
  ).catch(() => undefined)
  if (configured === undefined) {
    const fallback: ChatRoute = {
      provider: env.OPENBOT_CHAT_PROVIDER,
      model: env.OPENBOT_CHAT_MODEL,
      baseUrl: env.OPENBOT_CHAT_BASE_URL,
      apiKeyEnv: env.OPENBOT_CHAT_API_KEY_ENV,
      apiKey: process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? 'mock-key',
      contextWindow: 131_072,
      maxOutput: null,
      reasoning: false,
    }
    if (fallback.provider === 'deepseek-official') {
      return fallback
    }
    fallback.patch = await writeChatPatch(home, fallback)
    return fallback
  }

  const provider = configured.provider
  const route: ChatRoute = {
    provider: 'colax-user',
    model: session.model ?? provider.model ?? env.OPENBOT_CHAT_MODEL,
    baseUrl:
      provider.baseUrl === null || provider.baseUrl === ''
        ? env.OPENBOT_CHAT_BASE_URL
        : provider.baseUrl,
    apiKeyEnv: 'COLAX_PROVIDER_KEY',
    apiKey: configured.apiKey ?? process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? 'mock-key',
    contextWindow: provider.contextWindow ?? 131_072,
    maxOutput: provider.maxOutput,
    reasoning: provider.reasoning,
  }
  route.patch = await writeChatPatch(home, route, provider.label)
  return route
}

function chatRouteKey(route: ChatRoute): string {
  return `${route.provider}|${route.model}|${route.baseUrl}|${route.contextWindow}|${String(route.maxOutput)}|${String(route.reasoning)}`
}

async function writeChatPatch(
  home: string,
  route: ChatRoute,
  label = 'Hola Chat',
): Promise<string> {
  const path = join(home, 'sdk-chat.patch.yml')
  const maxTokens =
    route.maxOutput === null ? '' : `\n            maxTokens: ${String(route.maxOutput)}`
  const reasoning = route.reasoning
    ? '{ off: null, low: "low", medium: "medium", high: "high" }'
    : 'false'
  const body = `- id: llm-pi-ai
  config:
    providers:
      ${route.provider}:
        displayName: ${JSON.stringify(label)}
        api: openai-completions
        baseURL: ${JSON.stringify(route.baseUrl)}
        apiKeyEnv: ${route.apiKeyEnv}
        models:
          - id: ${JSON.stringify(route.model)}
            name: ${JSON.stringify(route.model)}
            contextWindow: ${String(route.contextWindow)}${maxTokens}
            reasoningEfforts: ${reasoning}
`
  await writeFile(path, body, 'utf8')
  return path
}

async function hasChatHistory(sessionId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: holaSessionEvents.id })
    .from(holaSessionEvents)
    .where(
      and(
        eq(holaSessionEvents.sessionId, sessionId),
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant', 'chat/stop']),
      ),
    )
    .limit(1)
  return row !== undefined
}

async function resolveCwd(session: SessionLike): Promise<string> {
  const cwd = session.workspaceDir ?? repoRoot()
  if (!existsSync(cwd)) {
    throw badRequest(`会话目录不存在：${cwd}`, 'CHAT_WORKSPACE_MISSING')
  }
  const info = await stat(cwd)
  if (!info.isDirectory()) {
    throw badRequest(`会话目录不是文件夹：${cwd}`, 'CHAT_WORKSPACE_INVALID')
  }
  return cwd
}

async function launchRuntime(
  ownerId: string,
  session: SessionLike,
): Promise<{ runtime: SdkRuntime; cwd: string }> {
  if (runtimes.size >= MAX_RUNTIMES) {
    const oldest = [...runtimes.values()]
      .filter((runtime) => !runtime.busy)
      .toSorted((a, b) => a.lastUsed - b.lastUsed)[0]
    if (oldest !== undefined) {
      oldest.close()
      runtimes.delete(oldest.sessionId)
    } else {
      throw conflict('当前并行会话过多，请稍后再试', 'CHAT_CAPACITY')
    }
  }

  const cwd = await resolveCwd(session)
  const home = await prepareHome(ownerId)
  const route = await resolveChatRoute(ownerId, home, session)
  const bin = join(repoRoot(), 'node_modules', '.bin', 'dsh')
  if (!existsSync(bin)) {
    throw badRequest('未找到 dsh 可执行文件，请先安装依赖', 'CHAT_RUNTIME_MISSING')
  }

  const args = ['--profile', 'sdk']
  if (route.patch !== undefined) {
    args.push('--patch', route.patch)
  }
  const child = spawn(bin, args, {
    cwd,
    env: {
      ...process.env,
      DSH_HOME: home,
      COLAX_USER_SCOPE: ownerId,
      DATABASE_URL: env.DATABASE_URL,
      [route.apiKeyEnv]: route.apiKey,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  const runtime = new SdkRuntime(session.id, ownerId, child)
  runtimes.set(session.id, runtime)
  try {
    await runtime.start(cwd, await hasChatHistory(session.id), route)
  } catch (error) {
    runtime.close()
    runtimes.delete(session.id)
    throw error
  }
  return { runtime, cwd }
}

async function ensureRuntime(ownerId: string, session: SessionLike): Promise<SdkRuntime> {
  const live = runtimes.get(session.id)
  if (live !== undefined) {
    const cwd = await resolveCwd(session)
    if (live.cwd !== cwd) {
      // SDK 的 cwd 在启动时固定；目录变化后只能重启运行时。
      live.close()
      runtimes.delete(session.id)
      return (await launchRuntime(ownerId, session)).runtime
    }
    const home = await prepareHome(ownerId)
    const route = await resolveChatRoute(ownerId, home, session)
    if (live.routeKey !== chatRouteKey(route)) {
      // 模型/供应商变化必须重启，否则继续使用旧路由。
      live.close()
      runtimes.delete(session.id)
      return (await launchRuntime(ownerId, session)).runtime
    }
    live.lastUsed = Date.now()
    await live.start(cwd, await hasChatHistory(session.id), route)
    return live
  }
  return (await launchRuntime(ownerId, session)).runtime
}

/** Persisted conversation, oldest first. */
export async function listChatMessages(
  ownerId: string,
  session: SessionLike,
): Promise<ChatMessage[]> {
  const rows = await db
    .select()
    .from(holaSessionEvents)
    .where(
      and(
        eq(holaSessionEvents.sessionId, session.id),
        inArray(holaSessionEvents.type, [
          'chat/user',
          'chat/assistant',
          'chat/reasoning',
          'chat/tool-call',
          'chat/tool-result',
          'chat/stop',
        ]),
      ),
    )
    .orderBy(asc(holaSessionEvents.seq))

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
  emit({ type: 'status', status: 'starting' })
  const runtime = await ensureRuntime(ownerId, session)
  if (runtime.busy) {
    throw conflict('该会话正在回复，请稍后再发', 'CHAT_BUSY')
  }
  runtime.busy = true
  runtime.lastUsed = Date.now()
  if (options.appendUser !== false) {
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
  }

  let settled = false
  let resolveTurn: (() => void) | undefined
  let rejectTurn: ((error: Error) => void) | undefined
  const turn = new Promise<void>((resolve, reject) => {
    resolveTurn = resolve
    rejectTurn = reject
  })
  void turn.catch(() => undefined)

  const finish = (): void => {
    if (!settled) {
      settled = true
      resolveTurn?.()
    }
  }
  const fail = (message: string): void => {
    if (!settled) {
      settled = true
      emit({ type: 'error', message })
      rejectTurn?.(new Error(message))
    }
  }
  let persistQueue: Promise<unknown> = Promise.resolve()
  const persist = (type: string, payload: Record<string, unknown>): void => {
    persistQueue = persistQueue
      .then(() => appendEvent(ownerId, session.id, { type, payload }))
      .catch(() => undefined)
  }

  let wasStopped = false
  const markStopped = (): void => {
    if (settled) {
      return
    }
    settled = true
    wasStopped = true
    void appendEvent(ownerId, session.id, {
      type: 'chat/stop',
      payload: { reason: 'user' },
    }).catch(() => undefined)
    emit({ type: 'stopped' })
    resolveTurn?.()
  }

  const offNotification = runtime.onNotification((frame) => {
    if (frame.method === 'session.status') {
      const status = (frame.params as { status?: 'idle' | 'running' } | undefined)?.status
      if (status !== undefined) {
        emit({ type: 'status', status })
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
        emit({ type: 'reasoning', text: reasoning })
      }
      const content = textOfBlocks(blocks)
      if (content !== '') {
        persist('chat/assistant', { text: content })
        emit({ type: 'assistant', text: content })
      }
      for (const block of blocks) {
        if (
          block.type === 'tool-call' &&
          typeof block.id === 'string' &&
          typeof block.name === 'string'
        ) {
          const call = { callId: block.id, name: block.name, arguments: block.arguments ?? '' }
          persist('chat/tool-call', call)
          emit({ type: 'tool-call', ...call })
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
        emit({ type: 'tool-result', callId, output, isError })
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
    await runtime.request('session/prompt', {
      sessionId: session.id,
      contentBlocks: [{ type: 'text', text: trimmed }],
    })
    const timeout = new Promise<void>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('模型响应超时，请稍后重试')),
        env.OPENBOT_CHAT_TIMEOUT_SECONDS * 1000,
      )
      timer.unref()
    })
    await Promise.race([turn, timeout])
    await persistQueue
    if (!wasStopped) {
      emit({ type: 'done' })
    }
  } catch (caught) {
    emit({
      type: 'error',
      message: caught instanceof Error ? caught.message : '会话失败',
    })
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
    offNotification()
    offExit()
    runtime.busy = false
    runtime.lastUsed = Date.now()
  }
}

/** 定期清理空闲运行时；返回的 disposer 在服务关闭时停掉全部运行时。 */
export function startChatRuntimeSweeper(): () => void {
  const timer = setInterval(() => {
    const now = Date.now()
    for (const [sessionId, runtime] of runtimes) {
      if (!runtime.busy && now - runtime.lastUsed > MAX_RUNTIME_SECONDS * 1000) {
        runtime.close()
        runtimes.delete(sessionId)
      }
    }
  }, 60_000)
  timer.unref()
  return () => clearInterval(timer)
}

/** Stop the turn a session is currently running; idle sessions are a no-op. */
/** Last user prompt in a session, used by regenerate. */
export async function lastUserText(sessionId: string): Promise<string | null> {
  const [row] = await db
    .select()
    .from(holaSessionEvents)
    .where(and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.type, 'chat/user')))
    .orderBy(desc(holaSessionEvents.seq))
    .limit(1)
  return typeof row?.payload.text === 'string' ? row.payload.text : null
}

export function stopChatRuntime(sessionId: string): boolean {
  const runtime = runtimes.get(sessionId)
  if (runtime === undefined || !runtime.busy) {
    return false
  }
  runtime.stop()
  return true
}

export function stopChatRuntimes(): void {
  for (const runtime of runtimes.values()) {
    runtime.close()
  }
  runtimes.clear()
}

/** 停止刚被删除会话的运行时，避免后台继续占用子进程。 */
export function stopChatSessions(sessionIds: readonly string[]): void {
  for (const sessionId of sessionIds) {
    const runtime = runtimes.get(sessionId)
    if (runtime !== undefined) {
      runtime.close()
      runtimes.delete(sessionId)
    }
  }
}
