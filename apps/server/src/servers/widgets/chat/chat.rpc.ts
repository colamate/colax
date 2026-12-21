/**
 * @name chat.rpc.ts
 * @description stderr prefix the Host bridge uses for transient assistant frames.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ChildProcess } from 'node:child_process'
import readline, { type Interface } from 'node:readline'

import type {
  AssistantStreamPayload,
  NotificationHandler,
  Pending,
  RpcFrame,
} from '@widget/chat/chat.types.js'

/** stderr prefix the Host bridge uses for transient assistant frames. */
export const STREAM_MARKER = '__COLAX_STREAM__'

/**
 * Parse one marked stderr line into a stream payload.
 *
 * @param line stderr line
 * @param marker configured prefix
 * @returns payload, or undefined when the line is ordinary logging
 */
export function parseStreamLine(
  line: string,
  marker = STREAM_MARKER,
): AssistantStreamPayload | undefined {
  if (!line.startsWith(marker)) {
    return undefined
  }
  try {
    const parsed = JSON.parse(line.slice(marker.length)) as AssistantStreamPayload
    return typeof parsed.sessionId === 'string' && typeof parsed.frame === 'object'
      ? parsed
      : undefined
  } catch {
    return undefined
  }
}

/**
 * Host 发起的 server-to-client 请求处理器。
 * 返回应答 result；返回 undefined 时走 `serverRequestResult` 的 fail-closed 默认应答。
 */
export type ServerRequestHandler = (
  frame: RpcFrame,
) => Promise<Record<string, unknown> | undefined> | Record<string, unknown> | undefined

/**
 * 解析 Harness SDK 的单行 JSON-RPC 帧。
 *
 * @param line 子进程 stdout 的一行文本
 * @returns 合法的帧返回对象；空行或非 JSON 返回 undefined，调用方直接丢弃
 */
export function parseRpcFrame(line: string): RpcFrame | undefined {
  const trimmed = line.trim()
  if (trimmed === '') {
    return undefined
  }
  try {
    const parsed = JSON.parse(trimmed) as RpcFrame
    if (typeof parsed !== 'object' || parsed === null) {
      return undefined
    }
    return parsed
  } catch {
    return undefined
  }
}

/**
 * 对 Harness 发起的 server-to-client 请求给出 fail-closed 默认应答。
 *
 * 无 UI 时不能让审批挂死整轮：审批一律拒绝，提问一律取消，其余未知
 * 方法返回空对象，避免上游新增请求类型时把会话卡死。
 *
 * @param method 请求方法名，如 `approval/request`
 * @returns 应答的 result 载荷
 */
export function serverRequestResult(method: string): Record<string, unknown> {
  if (method === 'approval/request') {
    return { outcome: 'rejected' }
  }
  if (method === 'user-question/ask') {
    return { cancelled: true }
  }
  return {}
}

/**
 * 行分隔 JSON-RPC 传输层：收发、超时、通知分发与退出通知。
 *
 * 从 `SdkRuntime` 抽出后可独立单测；运行时只保留会话维度的状态机
 * （cwd、路由指纹、忙闲），传输细节全部委托给本类。
 */
export class JsonRpcTransport {
  private readonly lines: Interface
  private readonly stderrLines: Interface
  private seq = 0
  private readonly pending = new Map<number, Pending>()
  private readonly handlers = new Set<NotificationHandler>()
  private readonly exitHandlers = new Set<(message: string) => void>()

  constructor(
    private readonly child: ChildProcess,
    onStream?: (payload: AssistantStreamPayload) => void,
    private readonly onServerRequest?: ServerRequestHandler,
  ) {
    this.lines = readline.createInterface({ input: child.stdout! })
    this.lines.on('line', (line) => this.handleLine(line))
    // 瞬态帧与日志共用 stderr；带前缀的行交给流回调，其余保持原样输出。
    this.stderrLines = readline.createInterface({ input: child.stderr! })
    this.stderrLines.on('line', (line) => {
      const payload = parseStreamLine(line)
      if (payload !== undefined) {
        onStream?.(payload)
        return
      }
      if (line.trim() !== '') {
        console.error(`[openbot-chat] ${line}`)
      }
    })
    child.once('exit', (code, signal) => {
      this.stderrLines.close()
      const message = `Harness SDK 退出（code=${String(code)}, signal=${String(signal)}）`
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer)
        pending.reject(new Error(message))
      }
      this.pending.clear()
      for (const handler of this.exitHandlers) {
        handler(message)
      }
    })
  }

  private handleLine(line: string): void {
    const frame = parseRpcFrame(line)
    if (frame === undefined) {
      return
    }

    if (frame.id !== undefined && frame.method !== undefined) {
      void this.handleServerRequest(frame)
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

  private async handleServerRequest(frame: RpcFrame): Promise<void> {
    let result: Record<string, unknown> | undefined
    try {
      result = await this.onServerRequest?.(frame)
    } catch {
      result = undefined
    }
    this.write({
      jsonrpc: '2.0',
      id: frame.id,
      result: result ?? serverRequestResult(frame.method ?? ''),
    })
  }

  private write(frame: Record<string, unknown>): void {
    if (!this.child.stdin?.writable) return
    this.child.stdin.write(`${JSON.stringify(frame)}\n`)
  }

  /**
   * 发送一次 JSON-RPC 请求并等待响应。
   *
   * @param method 方法名
   * @param params 参数对象
   * @param timeoutMs 超时毫秒数，默认 30s
   * @returns 响应的 result 载荷
   * @throws 子进程不可写或超时时抛出 Error
   */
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

  /**
   * 订阅服务端推送的 notification 帧。
   *
   * @param handler 通知处理器
   * @returns 取消订阅的 disposer
   */
  onNotification(handler: NotificationHandler): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  /**
   * 订阅子进程退出事件。
   *
   * @param handler 退出处理器，参数为人类可读的原因
   * @returns 取消订阅的 disposer
   */
  onExit(handler: (message: string) => void): () => void {
    this.exitHandlers.add(handler)
    return () => this.exitHandlers.delete(handler)
  }

  /** 关闭底层子进程。 */
  close(): void {
    this.lines.close()
    this.child.kill('SIGTERM')
  }
}
