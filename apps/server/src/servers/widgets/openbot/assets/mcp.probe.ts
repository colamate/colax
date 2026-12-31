/**
 * @name mcp.probe.ts
 * @description MCP 连接探测：stdio 子进程与 Streamable HTTP 的 initialize/tools/list。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { spawn } from 'node:child_process'

import type { McpRuntimeConfig } from '@widget/openbot/assets/mcp.manifest.js'

export type McpProbeStatus = 'connected' | 'needs_auth' | 'failed'

export interface McpProbeTool {
  readonly name: string
  readonly description?: string
}

export interface McpProbeResult {
  readonly status: McpProbeStatus
  readonly toolCount: number
  readonly tools: readonly McpProbeTool[]
  readonly message: string | null
}

const PROTOCOL_VERSION = '2025-06-18'
const CLIENT_INFO = { name: 'hola', version: '0.72.6' }
const MAX_TOOL_PAGES = 5

class ProbeError extends Error {
  readonly needsAuth: boolean

  constructor(message: string, needsAuth = false) {
    super(message)
    this.needsAuth = needsAuth
  }
}

function authStatusOf(status: number): boolean {
  return status === 401 || status === 403
}

function failureResult(error: unknown): McpProbeResult {
  if (error instanceof ProbeError) {
    return {
      status: error.needsAuth ? 'needs_auth' : 'failed',
      toolCount: 0,
      tools: [],
      message: error.message,
    }
  }
  return {
    status: 'failed',
    toolCount: 0,
    tools: [],
    message: error instanceof Error ? error.message : 'MCP 探测失败',
  }
}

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
    throw new ProbeError('MCP 服务未返回匹配的 JSON-RPC 响应')
  }
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new ProbeError('MCP 服务返回了非 JSON 响应')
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
  tools: McpProbeTool[]
  nextCursor?: string
} {
  const toolsRaw = result.tools
  if (!Array.isArray(toolsRaw)) return { tools: [] }
  const tools: McpProbeTool[] = []
  for (const item of toolsRaw) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as { name?: unknown; description?: unknown }
    if (typeof record.name !== 'string' || record.name === '') continue
    tools.push({
      name: record.name,
      ...(typeof record.description === 'string' && record.description !== ''
        ? { description: record.description }
        : {}),
    })
  }
  return {
    tools,
    ...(typeof result.nextCursor === 'string' ? { nextCursor: result.nextCursor } : {}),
  }
}

async function probeHttp(config: McpRuntimeConfig): Promise<McpProbeResult> {
  if (config.url === undefined || config.url === '') {
    throw new ProbeError('MCP url 为空')
  }
  let sessionId: string | undefined
  let nextId = 1
  const timeoutMs = Math.min(Math.max(config.toolCallTimeoutMs, 5_000), 20_000)
  const post = async (
    payload: Record<string, unknown>,
    expectResponse: boolean,
  ): Promise<Response> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(config.url!, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(sessionId === undefined ? {} : { 'mcp-session-id': sessionId }),
          ...config.headers,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      const responseSession = response.headers.get('mcp-session-id')
      if (responseSession !== null && responseSession !== '') sessionId = responseSession
      if (authStatusOf(response.status)) {
        throw new ProbeError(`MCP 服务要求鉴权（HTTP ${response.status}）`, true)
      }
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 200)
        throw new ProbeError(`MCP HTTP ${response.status}${detail === '' ? '' : `：${detail}`}`)
      }
      if (expectResponse) return response
      await response.text().catch(() => '')
      return response
    } catch (error) {
      if (controller.signal.aborted) throw new ProbeError('MCP 连接超时')
      if (error instanceof ProbeError) throw error
      throw new ProbeError(error instanceof Error ? error.message : 'MCP 网络请求失败')
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    const initId = nextId++
    const initResponse = await post(
      {
        jsonrpc: '2.0',
        id: initId,
        method: 'initialize',
        params: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: CLIENT_INFO,
        },
      },
      true,
    )
    const initMessage = await parseRpcResponse(initResponse, initId)
    const initError = rpcErrorOf(initMessage)
    if (initError !== null) throw new ProbeError(`MCP initialize 失败：${initError}`)
    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, false)
    const tools: McpProbeTool[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_TOOL_PAGES; page += 1) {
      const id = nextId++
      const response = await post(
        {
          jsonrpc: '2.0',
          id,
          method: 'tools/list',
          params: cursor === undefined ? {} : { cursor },
        },
        true,
      )
      const message = await parseRpcResponse(response, id)
      const error = rpcErrorOf(message)
      if (error !== null) throw new ProbeError(`MCP tools/list 失败：${error}`)
      const parsed = parseTools(
        typeof message.result === 'object' && message.result !== null
          ? (message.result as Record<string, unknown>)
          : {},
      )
      tools.push(...parsed.tools)
      if (parsed.nextCursor === undefined || parsed.nextCursor === '') break
      cursor = parsed.nextCursor
    }
    return { status: 'connected', toolCount: tools.length, tools, message: null }
  } finally {
    if (sessionId !== undefined) {
      const controller = new AbortController()
      const closeTimer = setTimeout(() => controller.abort(), 2_000)
      closeTimer.unref?.()
      void fetch(config.url, {
        method: 'DELETE',
        headers: { 'mcp-session-id': sessionId, ...config.headers },
        signal: controller.signal,
      }).catch(() => undefined)
    }
  }
}

async function probeStdio(config: McpRuntimeConfig): Promise<McpProbeResult> {
  if (config.command === undefined || config.command === '') {
    throw new ProbeError('MCP command 为空')
  }
  const timeoutMs = Math.min(Math.max(config.toolCallTimeoutMs, 5_000), 20_000)
  const child = spawn(config.command, config.args, {
    cwd: config.cwd,
    env: { ...process.env, ...config.env },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let stderr = ''
  let stdoutBuffer = ''
  let nextId = 1
  const pending = new Map<
    number,
    { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }
  >()
  let exitedError: ProbeError | undefined
  const handleLine = (line: string): void => {
    const trimmed = line.trim()
    if (trimmed === '') return
    let message: Record<string, unknown>
    try {
      message = JSON.parse(trimmed) as Record<string, unknown>
    } catch {
      return
    }
    if (typeof message.id === 'number') {
      const waiter = pending.get(message.id)
      if (waiter !== undefined) {
        pending.delete(message.id)
        waiter.resolve(message)
      }
    }
  }
  child.stdout.on('data', (chunk: Buffer) => {
    stdoutBuffer += chunk.toString('utf8')
    let newline = stdoutBuffer.indexOf('\n')
    while (newline >= 0) {
      handleLine(stdoutBuffer.slice(0, newline))
      stdoutBuffer = stdoutBuffer.slice(newline + 1)
      newline = stdoutBuffer.indexOf('\n')
    }
  })
  child.stderr.on('data', (chunk: Buffer) => {
    if (stderr.length < 400) stderr += chunk.toString('utf8')
  })
  const failAll = (error: ProbeError): void => {
    exitedError = error
    for (const waiter of pending.values()) waiter.reject(error)
    pending.clear()
  }
  child.on('error', (error) => {
    failAll(new ProbeError(`MCP 进程启动失败：${error.message}`))
  })
  child.on('exit', (code, signal) => {
    if (pending.size > 0) {
      const detail = stderr.replace(/\s+/g, ' ').trim().slice(0, 200)
      failAll(
        new ProbeError(
          `MCP 进程退出（${signal ?? `code ${String(code)}`}）${detail === '' ? '' : `：${detail}`}`,
        ),
      )
    }
  })
  const request = (
    payload: Record<string, unknown>,
    expectResponse: boolean,
  ): Promise<Record<string, unknown>> => {
    if (exitedError !== undefined) return Promise.reject(exitedError)
    if (child.stdin.destroyed || child.stdin.writableEnded) {
      return Promise.reject(new ProbeError('MCP stdin 已关闭'))
    }
    return new Promise((resolve, reject) => {
      const id = payload.id
      const timer = setTimeout(() => {
        if (typeof id === 'number') pending.delete(id)
        reject(new ProbeError('MCP 进程响应超时'))
      }, timeoutMs)
      const cleanup = (): void => clearTimeout(timer)
      if (expectResponse && typeof id === 'number') {
        pending.set(id, {
          resolve: (value) => {
            cleanup()
            resolve(value)
          },
          reject: (error) => {
            cleanup()
            reject(error)
          },
        })
      }
      try {
        child.stdin.write(`${JSON.stringify(payload)}\n`)
      } catch (error) {
        cleanup()
        if (typeof id === 'number') pending.delete(id)
        reject(new ProbeError(error instanceof Error ? error.message : 'MCP 写入失败'))
        return
      }
      if (!expectResponse) {
        cleanup()
        resolve({})
      }
    })
  }
  try {
    const initId = nextId++
    const initMessage = await request(
      {
        jsonrpc: '2.0',
        id: initId,
        method: 'initialize',
        params: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: CLIENT_INFO,
        },
      },
      true,
    )
    const initError = rpcErrorOf(initMessage)
    if (initError !== null) throw new ProbeError(`MCP initialize 失败：${initError}`)
    await request({ jsonrpc: '2.0', method: 'notifications/initialized' }, false)
    const tools: McpProbeTool[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_TOOL_PAGES; page += 1) {
      const id = nextId++
      const message = await request(
        {
          jsonrpc: '2.0',
          id,
          method: 'tools/list',
          params: cursor === undefined ? {} : { cursor },
        },
        true,
      )
      const error = rpcErrorOf(message)
      if (error !== null) throw new ProbeError(`MCP tools/list 失败：${error}`)
      const parsed = parseTools(
        typeof message.result === 'object' && message.result !== null
          ? (message.result as Record<string, unknown>)
          : {},
      )
      tools.push(...parsed.tools)
      if (parsed.nextCursor === undefined || parsed.nextCursor === '') break
      cursor = parsed.nextCursor
    }
    return { status: 'connected', toolCount: tools.length, tools, message: null }
  } finally {
    if (pending.size > 0) {
      for (const waiter of pending.values()) waiter.reject(new ProbeError('MCP 探测结束'))
      pending.clear()
    }
    child.stdin.end()
    child.kill('SIGTERM')
    const timer = setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL')
    }, 1_000)
    timer.unref?.()
  }
}

/**
 * 探测 MCP 服务连通性并列出工具；不抛出异常，失败状态写入结果。
 *
 * @param config 合并了密钥的完整运行时配置
 * @returns 探测状态、工具数量与工具列表
 */
export async function probeMcpServerConfig(config: McpRuntimeConfig): Promise<McpProbeResult> {
  try {
    if (config.transport === 'stdio') {
      return await probeStdio(config)
    }
    return await probeHttp(config)
  } catch (error) {
    return failureResult(error)
  }
}
