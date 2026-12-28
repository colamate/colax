/**
 * @name chat.runtime.ts
 * @description 单个会话的 SDK 子进程封装：传输委托给 JsonRpcTransport，本类只保留会话状态机。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'

import { and, eq, inArray } from 'drizzle-orm'

import { env } from '@common/libs/env.js'
import { db, sqliteFilePath } from '@common/database/client.js'
import { holaSessionEvents } from '@common/database/schema.js'
import { badRequest, conflict } from '@common/libs/app-error.js'
import { prepareHome, repoRoot, resolveDshLauncher } from '@widget/host/host.service.js'
import { buildMcpRuntimeEnv, writeMcpPatchForOwner } from '@widget/openbot/assets/mcp.patch.js'
import { chatRouteKey, resolveChatRoute, type ChatRoute } from '@widget/chat/chat.route.js'
import {
  JsonRpcTransport,
  STREAM_MARKER,
  type ServerRequestHandler,
} from '@widget/chat/chat.rpc.js'
import type {
  AssistantStreamPayload,
  NotificationHandler,
  SessionLike,
} from '@widget/chat/chat.types.js'

const MAX_RUNTIME_SECONDS = 15 * 60
const MAX_RUNTIMES = 4
const runtimes = new Map<string, SdkRuntime>()

/** 单个会话的 SDK 子进程封装：传输委托给 JsonRpcTransport，本类只保留会话状态机。 */
class SdkRuntime {
  readonly sessionId: string
  readonly userId: string
  private readonly transport: JsonRpcTransport
  private readonly child: ChildProcess
  private ready = false
  stopped = false
  cwd = ''
  /** 当前运行时实际绑定的模型 id；用于给落库回复标注来源。 */
  model = ''
  /** 当前运行时绑定的模型路由；变化时必须重启，cwd 与模型都在启动时固定。 */
  routeKey = ''
  private starting: Promise<void> | undefined
  private serverRequestHandler: ServerRequestHandler | undefined
  busy = false
  /** MCP 资产变更时置位；忙碌回合结束后由下一条消息触发重建。 */
  pendingRestart = false
  lastUsed = Date.now()

  constructor(sessionId: string, userId: string, child: ChildProcess) {
    this.sessionId = sessionId
    this.userId = userId
    this.child = child
    this.transport = new JsonRpcTransport(
      child,
      (payload) => {
        for (const handler of this.streamHandlers) {
          handler(payload)
        }
      },
      (frame) => this.serverRequestHandler?.(frame),
    )
    this.transport.onExit((message) => {
      for (const handler of this.exitHandlers) {
        handler(message)
      }
      if (runtimes.get(sessionId) === this) {
        runtimes.delete(sessionId)
      }
    })
  }

  private readonly exitHandlers = new Set<(message: string) => void>()
  private readonly streamHandlers = new Set<(payload: AssistantStreamPayload) => void>()

  /** 订阅 Host 侧转发的瞬态增量帧。 */
  onAssistantStream(handler: (payload: AssistantStreamPayload) => void): () => void {
    this.streamHandlers.add(handler)
    return () => this.streamHandlers.delete(handler)
  }

  /** 委托传输层发送请求；保留旧调用点不变。 */
  request(method: string, params: Record<string, unknown>, timeoutMs = 30_000): Promise<unknown> {
    return this.transport.request(method, params, timeoutMs)
  }

  /** 设置当前轮次的 Host 请求处理器；未设置或返回 undefined 时走 fail-closed。 */
  setServerRequestHandler(handler: ServerRequestHandler | undefined): void {
    this.serverRequestHandler = handler
  }

  onNotification(handler: NotificationHandler): () => void {
    return this.transport.onNotification(handler)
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
          ...(route.reasoningEffort === null ? {} : { reasoningEffort: route.reasoningEffort }),
          ...(route.maxOutput === null ? {} : { maxTokens: route.maxOutput }),
        },
        60_000,
      )
      if (hasHistory) {
        // 上次运行时可能已持久化对话；resume 只是尽力而为，日志缺失时直接开新会话。
        await this.request('session/resume', { sessionId: this.sessionId }).catch(() => undefined)
      }
      // initialize 的 cwd 已固定进程目录；再尽力同步 Harness 的工作区边界，
      // 让 workspace-write 与审批策略跟随会话目录，老版本直接忽略该方法。
      await this.request('session/working-directory/set', {
        sessionId: this.sessionId,
        path: cwd,
      }).catch(() => undefined)
      this.model = route.model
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
    this.transport.close()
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

/**
 * 解析会话生效的工作目录：显式目录优先，否则回退仓库根。
 *
 * @param session 仅含目录字段的会话投影
 * @returns 存在且为目录的绝对路径
 * @throws 目录缺失或不是文件夹时抛出对应的 AppError
 */
export async function resolveCwd(session: SessionLike): Promise<string> {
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
  const launcher = resolveDshLauncher()
  if (launcher === undefined) {
    throw badRequest('未找到 dsh 可执行文件，请先安装依赖', 'CHAT_RUNTIME_MISSING')
  }

  const assetPatch = await writeMcpPatchForOwner(ownerId).catch(() => undefined)
  const mcpEnv = await buildMcpRuntimeEnv(ownerId).catch(() => ({}))
  const args = [...launcher.args, '--profile', 'sdk']
  if (route.patch !== undefined) {
    args.push('--patch', route.patch)
  }
  if (assetPatch !== undefined && assetPatch !== route.patch) {
    args.push('--patch', assetPatch)
  }
  const child = spawn(launcher.command, args, {
    cwd,
    env: {
      ...process.env,
      ...mcpEnv,
      DSH_HOME: home,
      COLAX_USER_SCOPE: ownerId,
      COLAX_CHAT_STREAM_MARKER: STREAM_MARKER,
      STORAGE_DRIVER: env.STORAGE_DRIVER,
      SQLITE_PATH: sqliteFilePath,
      DATABASE_URL: env.DATABASE_URL,
      // 空密钥不覆盖进程环境，保证 DEEPSEEK_API_KEY 等真实环境变量可以直接生效。
      ...(route.apiKey === '' ? {} : { [route.apiKeyEnv]: route.apiKey }),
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
    if (live.pendingRestart && !live.busy) {
      // MCP patch 只在进程启动时加载：空闲会话在下一条消息前重建，通过 session/resume 保留历史。
      live.close()
      runtimes.delete(session.id)
      return (await launchRuntime(ownerId, session)).runtime
    }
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

/**
 * 资产变更后使该用户的会话运行时失效。
 * Skills 由 DSH 文件 watcher 热更新，不重启进程；MCP patch 需要重启：
 * 空闲运行时立即关闭，忙碌运行时标记待重启，在当前回合结束后的下一条消息前重建。
 *
 * @param ownerId 资产归属用户
 * @param kind 变更的资产类型
 */
export function invalidateAssetRuntimes(ownerId: string, kind: 'skill' | 'mcp'): void {
  if (kind !== 'mcp') return
  for (const [sessionId, runtime] of runtimes) {
    if (runtime.userId !== ownerId) continue
    if (runtime.busy) {
      runtime.pendingRestart = true
      continue
    }
    runtime.close()
    runtimes.delete(sessionId)
  }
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
