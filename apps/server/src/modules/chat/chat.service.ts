/**
 * In-Hola AI chat, backed by the DeepSeek Harness SDK runtime.
 *
 * Hola owns the conversation UI; this service owns one `dsh --profile sdk`
 * child process per product session and bridges its newline-framed JSON-RPC
 * protocol to a small SSE event stream. The product session id doubles as the
 * SDK session id so a restarted runtime can `session/resume` its history.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import readline, { type Interface } from 'node:readline'

import { and, asc, eq, inArray } from 'drizzle-orm'

import { env } from '../../config/env.js'
import { db } from '../../db/client.js'
import { holaSessionEvents } from '../../db/schema.js'
import { badRequest, conflict } from '../../lib/app-error.js'
import { prepareHome, repoRoot } from '../host/host.service.js'
import { appendEvent } from '../session/session.service.js'

/** One persisted chat bubble. */
export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  text: string
  createdAt: string
}

/** Frames the SSE route forwards to the browser. */
export type ChatFrame =
  | { type: 'status'; status: 'starting' | 'running' | 'idle' }
  | { type: 'assistant'; text: string }
  | { type: 'tool'; name: string }
  | { type: 'error'; message: string }
  | { type: 'done' }

interface SessionLike {
  id: string
  workspaceDir: string | null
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
  cwd = ''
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
      // Server-to-client requests: approvals are rejected and questions are
      // dismissed, so a headless turn can never hang waiting for a UI.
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

  async start(cwd: string, hasHistory: boolean): Promise<void> {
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
          provider: env.OPENBOT_CHAT_PROVIDER,
          model: env.OPENBOT_CHAT_MODEL,
          approvalRequests: true,
        },
        60_000,
      )
      if (hasHistory) {
        // A previous runtime may have persisted this conversation; resume is
        // best-effort, and a missing log simply starts a fresh SDK session.
        await this.request('session/resume', { sessionId: this.sessionId }).catch(() => undefined)
      }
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
}

async function sdkPatchPath(home: string): Promise<string | undefined> {
  if (env.OPENBOT_CHAT_PROVIDER === 'deepseek-official') {
    return undefined
  }
  const path = join(home, 'sdk-chat.patch.yml')
  const body = `- id: llm-pi-ai
  config:
    providers:
      ${env.OPENBOT_CHAT_PROVIDER}:
        displayName: Hola Chat
        api: openai-completions
        baseURL: ${JSON.stringify(env.OPENBOT_CHAT_BASE_URL)}
        apiKeyEnv: ${env.OPENBOT_CHAT_API_KEY_ENV}
        models:
          - id: ${env.OPENBOT_CHAT_MODEL}
            name: ${env.OPENBOT_CHAT_MODEL}
            contextWindow: 131072
            reasoningEfforts: false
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
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant']),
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
  const patch = await sdkPatchPath(home)
  const bin = join(repoRoot(), 'node_modules', '.bin', 'dsh')
  if (!existsSync(bin)) {
    throw badRequest('未找到 dsh 可执行文件，请先安装依赖', 'CHAT_RUNTIME_MISSING')
  }

  const args = ['--profile', 'sdk']
  if (patch !== undefined) {
    args.push('--patch', patch)
  }
  const keyEnv = env.OPENBOT_CHAT_API_KEY_ENV
  const child = spawn(bin, args, {
    cwd,
    env: {
      ...process.env,
      DSH_HOME: home,
      COLAX_USER_SCOPE: ownerId,
      DATABASE_URL: env.DATABASE_URL,
      [keyEnv]: process.env[keyEnv] ?? 'mock-key',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  const runtime = new SdkRuntime(session.id, ownerId, child)
  runtimes.set(session.id, runtime)
  try {
    await runtime.start(cwd, await hasChatHistory(session.id))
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
      // The configured directory changed; the SDK cwd is fixed at launch.
      live.close()
      runtimes.delete(session.id)
      return (await launchRuntime(ownerId, session)).runtime
    }
    live.lastUsed = Date.now()
    await live.start(cwd, await hasChatHistory(session.id))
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
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant']),
      ),
    )
    .orderBy(asc(holaSessionEvents.seq))

  return rows.map((row) => ({
    id: row.id,
    role: row.type === 'chat/user' ? 'user' : 'assistant',
    text: typeof row.payload.text === 'string' ? row.payload.text : '',
    createdAt: row.createdAt.toISOString(),
  }))
}

function assistantText(event: Record<string, unknown>): string {
  const data = event.data as { message?: { content?: unknown[] } } | undefined
  const blocks = data?.message?.content
  if (!Array.isArray(blocks)) {
    return ''
  }
  return blocks
    .filter(
      (block): block is { type: string; text: string } =>
        typeof block === 'object' &&
        block !== null &&
        (block as { type?: string }).type === 'text' &&
        typeof (block as { text?: string }).text === 'string',
    )
    .map((block) => block.text)
    .join('')
}

/**
 * Send one user turn and stream the runtime's assistant output.
 * Resolves after the harness turn ends; never throws after the stream starts.
 */
export async function streamChat(
  ownerId: string,
  session: SessionLike,
  text: string,
  emit: (frame: ChatFrame) => void,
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
  await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })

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
      const content = assistantText(event)
      if (content !== '') {
        void appendEvent(ownerId, session.id, {
          type: 'chat/assistant',
          payload: { text: content },
        })
        emit({ type: 'assistant', text: content })
      }
      return
    }
    if (type === 'tool/call') {
      const data = event.data as { name?: string } | undefined
      if (typeof data?.name === 'string') {
        emit({ type: 'tool', name: data.name })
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
  const offExit = runtime.onExit((message) => fail(message))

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
    emit({ type: 'done' })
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

/** Kill idle runtimes and every runtime on server shutdown. */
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

export function stopChatRuntimes(): void {
  for (const runtime of runtimes.values()) {
    runtime.close()
  }
  runtimes.clear()
}
