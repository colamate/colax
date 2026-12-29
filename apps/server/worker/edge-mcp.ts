/**
 * @name edge-mcp.ts
 * @description 云端 Worker 的 Streamable HTTP MCP 客户端：initialize / tools/list / tools/call。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { McpRuntimeConfig } from '@widget/openbot/assets/mcp.manifest.js'

export interface EdgeMcpTool {
  readonly name: string
  readonly description?: string
  readonly inputSchema: Record<string, unknown>
}

export interface EdgeMcpCallResult {
  readonly text: string
  readonly isError: boolean
}

/** MCP 协议错误；needsAuth 表示服务返回 401/403。 */
export class EdgeMcpError extends Error {
  readonly needsAuth: boolean

  constructor(message: string, needsAuth = false) {
    super(message)
    this.needsAuth = needsAuth
  }
}

const PROTOCOL_VERSION = '2025-06-18'
const CLIENT_INFO = { name: 'hola-cloud', version: '0.67.0' }
const MAX_TOOL_PAGES = 5
const MAX_OUTPUT_CHARS = 8_000

function parseSseForId(text: string, id: number): Record<string, unknown> | undefined {
  let buffer = text
  for (;;) {
    const boundary = buffer.indexOf('\n\n')
    const block = boundary >= 0 ? buffer.slice(0, boundary) : buffer
    if (boundary >= 0) buffer = buffer.slice(boundary + 2)
    for (const rawLine of block.split('\n')) {
      const line = rawLine.replace(/\r$/, '')
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '' || data === '[DONE]') continue
      try {
        const parsed = JSON.parse(data) as Record<string, unknown>
        if (parsed.id === id) return parsed
      } catch {
        // 忽略非 JSON keep-alive 行。
      }
    }
    if (boundary < 0) return undefined
  }
}

async function parseRpcResponse(response: Response, id: number): Promise<Record<string, unknown>> {
  const contentType = response.headers.get('content-type') ?? ''
  const text = await response.text()
  if (
    contentType.includes('text/event-stream') ||
    text.startsWith('event:') ||
    text.startsWith('data:')
  ) {
    const parsed = parseSseForId(text, id)
    if (parsed !== undefined) return parsed
    throw new EdgeMcpError('MCP 服务未返回匹配的 JSON-RPC 响应')
  }
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new EdgeMcpError('MCP 服务返回了非 JSON 响应')
  }
}

function rpcErrorOf(message: Record<string, unknown>): string | null {
  const error = message.error
  if (typeof error !== 'object' || error === null) return null
  const detail = error as { message?: unknown; code?: unknown }
  return typeof detail.message === 'string'
    ? detail.message
    : `JSON-RPC error ${String(detail.code ?? 'unknown')}`
}

function parseTools(result: Record<string, unknown>): {
  tools: EdgeMcpTool[]
  nextCursor?: string
} {
  const raw = result.tools
  if (!Array.isArray(raw)) return { tools: [] }
  const tools: EdgeMcpTool[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as { name?: unknown; description?: unknown; inputSchema?: unknown }
    if (typeof record.name !== 'string' || record.name === '') continue
    const inputSchema =
      typeof record.inputSchema === 'object' &&
      record.inputSchema !== null &&
      !Array.isArray(record.inputSchema)
        ? (record.inputSchema as Record<string, unknown>)
        : { type: 'object', properties: {} }
    tools.push({
      name: record.name,
      ...(typeof record.description === 'string' && record.description !== ''
        ? { description: record.description }
        : {}),
      inputSchema,
    })
  }
  return {
    tools,
    ...(typeof result.nextCursor === 'string' && result.nextCursor !== ''
      ? { nextCursor: result.nextCursor }
      : {}),
  }
}

function textOfToolResult(result: Record<string, unknown>): string {
  const parts: string[] = []
  const content = result.content
  if (Array.isArray(content)) {
    for (const item of content) {
      if (typeof item !== 'object' || item === null) continue
      const block = item as { type?: unknown; text?: unknown; uri?: unknown; name?: unknown }
      if (block.type === 'text' && typeof block.text === 'string') {
        parts.push(block.text)
      } else if (block.type === 'resource_link') {
        parts.push(`[resource] ${String(block.name ?? block.uri ?? '')}`)
      } else if (block.type === 'image') {
        parts.push('[image omitted]')
      } else if (block.type === 'audio') {
        parts.push('[audio omitted]')
      } else if (block.type === 'resource' && typeof block.text === 'string') {
        parts.push(block.text)
      } else if (block.type === 'resource') {
        parts.push('[resource omitted]')
      }
    }
  }
  if (parts.length === 0 && result.structuredContent !== undefined) {
    try {
      parts.push(JSON.stringify(result.structuredContent))
    } catch {
      // 忽略无法序列化的 structuredContent。
    }
  }
  const text = parts.join('\n')
  return text.length <= MAX_OUTPUT_CHARS ? text : `${text.slice(0, MAX_OUTPUT_CHARS)}\n…[truncated]`
}

function augmentSignal(
  timeoutMs: number,
  external?: AbortSignal,
): {
  signal: AbortSignal
  cleanup: () => void
} {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref?.()
  const onAbort = (): void => controller.abort()
  if (external !== undefined) {
    if (external.aborted) controller.abort()
    else external.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer)
      external?.removeEventListener('abort', onAbort)
    },
  }
}

/** 单个 Streamable HTTP MCP 服务的连接会话。 */
export class EdgeMcpConnection {
  private readonly config: McpRuntimeConfig
  private readonly timeoutMs: number
  private sessionId: string | undefined
  private nextId = 1

  constructor(config: McpRuntimeConfig, timeoutMs?: number) {
    this.config = config
    this.timeoutMs = timeoutMs ?? Math.min(Math.max(config.toolCallTimeoutMs, 5_000), 60_000)
  }

  private async post(
    payload: Record<string, unknown>,
    expectResponse: boolean,
    signal?: AbortSignal,
  ): Promise<Response> {
    if (this.config.url === undefined || this.config.url === '') {
      throw new EdgeMcpError('MCP url 为空')
    }
    const { signal: combined, cleanup } = augmentSignal(Math.min(this.timeoutMs, 30_000), signal)
    try {
      const response = await fetch(this.config.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(this.sessionId === undefined ? {} : { 'mcp-session-id': this.sessionId }),
          ...this.config.headers,
        },
        body: JSON.stringify(payload),
        signal: combined,
      })
      const nextSession = response.headers.get('mcp-session-id')
      if (nextSession !== null && nextSession !== '') this.sessionId = nextSession
      if (response.status === 401 || response.status === 403) {
        throw new EdgeMcpError(`MCP 服务要求鉴权（HTTP ${response.status}）`, true)
      }
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 200)
        throw new EdgeMcpError(`MCP HTTP ${response.status}${detail === '' ? '' : `：${detail}`}`)
      }
      if (expectResponse) return response
      await response.text().catch(() => '')
      return response
    } catch (error) {
      if (error instanceof EdgeMcpError) throw error
      if (combined.aborted) throw new EdgeMcpError('MCP 请求超时或已取消')
      throw new EdgeMcpError(error instanceof Error ? error.message : 'MCP 网络请求失败')
    } finally {
      cleanup()
    }
  }

  /** 建立 MCP 会话并发送 notifications/initialized。 */
  async connect(signal?: AbortSignal): Promise<void> {
    const id = this.nextId++
    const response = await this.post(
      {
        jsonrpc: '2.0',
        id,
        method: 'initialize',
        params: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: CLIENT_INFO,
        },
      },
      true,
      signal,
    )
    const message = await parseRpcResponse(response, id)
    const error = rpcErrorOf(message)
    if (error !== null) throw new EdgeMcpError(`MCP initialize 失败：${error}`)
    await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' }, false, signal)
  }

  /** 读取工具列表（分页最多 5 页）。 */
  async listTools(signal?: AbortSignal): Promise<EdgeMcpTool[]> {
    const tools: EdgeMcpTool[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_TOOL_PAGES; page += 1) {
      const id = this.nextId++
      const response = await this.post(
        {
          jsonrpc: '2.0',
          id,
          method: 'tools/list',
          params: cursor === undefined ? {} : { cursor },
        },
        true,
        signal,
      )
      const message = await parseRpcResponse(response, id)
      const error = rpcErrorOf(message)
      if (error !== null) throw new EdgeMcpError(`MCP tools/list 失败：${error}`)
      const parsed = parseTools(
        typeof message.result === 'object' && message.result !== null
          ? (message.result as Record<string, unknown>)
          : {},
      )
      tools.push(...parsed.tools)
      if (parsed.nextCursor === undefined) break
      cursor = parsed.nextCursor
    }
    return tools
  }

  /** 调用 MCP 工具并转换为可落库的文本结果。 */
  async callTool(
    name: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<EdgeMcpCallResult> {
    const id = this.nextId++
    const response = await this.post(
      {
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: { name, arguments: args },
      },
      true,
      signal,
    )
    const message = await parseRpcResponse(response, id)
    const error = rpcErrorOf(message)
    if (error !== null) throw new EdgeMcpError(`MCP 工具调用失败：${error}`)
    const result =
      typeof message.result === 'object' && message.result !== null
        ? (message.result as Record<string, unknown>)
        : {}
    const text = textOfToolResult(result)
    return {
      text: text === '' ? '（无输出）' : text,
      isError: result.isError === true,
    }
  }

  /** 关闭 MCP 会话；失败静默忽略，避免影响主流程。 */
  async close(): Promise<void> {
    if (this.sessionId === undefined || this.config.url === undefined) return
    const { signal, cleanup } = augmentSignal(2_000)
    try {
      await fetch(this.config.url, {
        method: 'DELETE',
        headers: { 'mcp-session-id': this.sessionId, ...this.config.headers },
        signal,
      })
    } catch {
      // 会话关闭失败不阻断工具调用结果返回。
    } finally {
      cleanup()
    }
  }
}
