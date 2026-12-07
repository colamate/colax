/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import readline, { type Interface } from 'node:readline'

import { and, eq, inArray } from 'drizzle-orm'

import { env } from '../../../../common/libs/env.js'
import { db } from '../../../../common/database/client.js'
import { holaSessionEvents } from '../../../../common/database/schema.js'
import { badRequest, conflict } from '../../../../common/libs/app-error.js'
import { prepareHome, repoRoot } from '../host/host.service.js'
import { chatRouteKey, resolveChatRoute, type ChatRoute } from './chat.route.js'
import type { NotificationHandler, Pending, RpcFrame, SessionLike } from './chat.types.js'

const MAX_RUNTIME_SECONDS = 15 * 60
const MAX_RUNTIMES = 4
const runtimes = new Map<string, SdkRuntime>()

/** 单个会话的 SDK 子进程封装：JSON-RPC 收发、通知分发与生命周期。 */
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

/**
 * 获取会话的运行时；目录或模型路由变化时重建进程。
 *
 * @param ownerId 会话归属用户
 * @param session 会话投影
 * @returns 可用的 SDK 运行时
 * @throws 目录缺失、并行超限或 dsh 不可用时抛出对应 AppError
 */
export async function ensureRuntime(ownerId: string, session: SessionLike): Promise<SdkRuntime> {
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

/**
 * 停止会话当前正在生成的回合；空闲会话是 no-op。
 *
 * @param sessionId 会话 id
 * @returns 确实停止返回 true
 */
export function stopChatRuntime(sessionId: string): boolean {
  const runtime = runtimes.get(sessionId)
  if (runtime === undefined || !runtime.busy) {
    return false
  }
  runtime.stop()
  return true
}

/** 停止全部运行时并清空表，服务关闭时调用。 */
export function stopChatRuntimes(): void {
  for (const runtime of runtimes.values()) {
    runtime.close()
  }
  runtimes.clear()
}

/**
 * 停止刚被删除会话的运行时，避免后台继续占用子进程。
 *
 * @param sessionIds 待停止的会话 id 列表
 */
export function stopChatSessions(sessionIds: readonly string[]): void {
  for (const sessionId of sessionIds) {
    const runtime = runtimes.get(sessionId)
    if (runtime !== undefined) {
      runtime.close()
      runtimes.delete(sessionId)
    }
  }
}
