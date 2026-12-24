/**
 * @name fastify-lite.ts
 * @description 面向 Cloudflare Workers 的最小 Fastify 兼容路由层，复用现有业务路由插件。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http'

import { AppError } from '@common/libs/app-error.js'
import { corsOrigins, env } from '@common/libs/env.js'

/** 与 `app.ts` 对齐的 Tauri WebView Origin。 */
const TAURI_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']
const DEV_LOOPBACK_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/
const DEFAULT_BODY_LIMIT_BYTES = 16 * 1024 * 1024

type Hook = (request: EdgeRequest, reply: EdgeReply) => unknown | Promise<unknown>
type Handler = (request: EdgeRequest, reply: EdgeReply) => unknown | Promise<unknown>

/** 路由处理器看到的请求对象；字段与路由代码使用的 FastifyRequest 子集一致。 */
export interface EdgeRequest {
  method: string
  url: string
  headers: IncomingHttpHeaders
  params: Record<string, string>
  query: Record<string, unknown>
  body: unknown
  ip: string
  auth?: {
    sub: string
    kind: 'user' | 'manager'
    roles: string[]
    permissions: string[]
  }
  log: {
    info: (...args: unknown[]) => void
    warn: (...args: unknown[]) => void
    error: (...args: unknown[]) => void
    debug: (...args: unknown[]) => void
  }
}

/** 路由处理器看到的响应对象；支持链式 code/header/send 与 SSE hijack。 */
export class EdgeReply {
  statusCode = 200
  readonly headers = new Map<string, string>()
  payload: unknown
  sent = false
  hijacked = false
  readonly raw: ServerResponse
  readonly origin: string | undefined
  readonly corsEnabled: boolean

  constructor(raw: ServerResponse, origin: string | undefined, corsEnabled: boolean) {
    this.raw = raw
    this.origin = origin
    this.corsEnabled = corsEnabled
  }

  code(status: number): EdgeReply {
    this.statusCode = status
    return this
  }

  status(status: number): EdgeReply {
    return this.code(status)
  }

  header(name: string, value: string | number): EdgeReply {
    this.headers.set(name.toLowerCase(), String(value))
    return this
  }

  send(payload?: unknown): EdgeReply {
    this.payload = payload
    this.sent = true
    return this
  }

  hijack(): void {
    this.hijacked = true
    this.sent = true
  }
}

interface RouteOptions {
  preHandler?: Hook | Hook[]
  bodyLimit?: number
  [key: string]: unknown
}

interface RegisteredRoute {
  method: string
  plainPath: string
  staticSegments: number
  pattern: RegExp
  paramNames: string[]
  hooks: Hook[]
  handler: Handler
  bodyLimit: number
}

function normalizePath(path: string): string {
  const collapsed = path.replace(/\/{2,}/g, '/')
  if (collapsed === '' || collapsed === '/') return '/'
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed
}

function joinRoutePath(prefix: string, path: string): string {
  const raw = `${prefix}${path.startsWith('/') ? path : `/${path}`}`
  return normalizePath(raw)
}

function joinPrefix(parent: string, child: string | undefined): string {
  if (child === undefined || child === '') return parent
  const normalized = child.startsWith('/') ? child : `/${child}`
  return normalizePath(`${parent}${normalized}`)
}

function compilePattern(path: string): { pattern: RegExp; paramNames: string[] } {
  const paramNames: string[] = []
  if (path === '/') {
    return { pattern: /^\/?$/, paramNames }
  }
  const segments = path.split('/').filter((segment) => segment !== '')
  const source = segments
    .map((segment) => {
      if (segment.startsWith(':')) {
        paramNames.push(segment.slice(1))
        return '([^/]+)'
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('/')
  return { pattern: new RegExp(`^/${source}/?$`), paramNames }
}

function parseQuery(searchParams: URLSearchParams): Record<string, unknown> {
  const query: Record<string, unknown> = {}
  for (const [key, value] of searchParams.entries()) {
    const existing = query[key]
    if (existing === undefined) {
      query[key] = value
    } else if (Array.isArray(existing)) {
      existing.push(value)
    } else {
      query[key] = [existing, value]
    }
  }
  return query
}

function originAllowed(origin: string): boolean {
  const allowed: Array<string | RegExp> =
    env.NODE_ENV === 'production'
      ? [...corsOrigins, ...TAURI_ORIGINS]
      : [...corsOrigins, ...TAURI_ORIGINS, DEV_LOOPBACK_ORIGIN]
  return allowed.some((entry) =>
    typeof entry === 'string' ? entry === origin : entry.test(origin),
  )
}

function clientIp(request: IncomingMessage): string {
  const cf = request.headers['cf-connecting-ip']
  if (typeof cf === 'string' && cf !== '') return cf
  const forwarded = request.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded !== '') {
    const first = forwarded.split(',')[0]?.trim()
    if (first !== undefined && first !== '') return first
  }
  return request.socket.remoteAddress ?? '127.0.0.1'
}

async function readBody(request: IncomingMessage, limit: number): Promise<unknown> {
  if (request.method === 'GET' || request.method === 'HEAD') return undefined
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Uint8Array)
    size += buffer.byteLength
    if (size > limit) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large')
    }
    chunks.push(buffer)
  }
  if (size === 0) return undefined
  const raw = Buffer.concat(chunks)
  const contentType = String(request.headers['content-type'] ?? '').toLowerCase()
  const text = raw.toString('utf8')
  if (contentType.includes('application/json') || contentType === '') {
    try {
      return JSON.parse(text) as unknown
    } catch {
      if (contentType === '') return text
      throw new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON')
    }
  }
  return text
}

function errorBody(
  error: unknown,
  method: string,
  path: string,
): { status: number; body: unknown } {
  if (error instanceof AppError) {
    return {
      status: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
      },
    }
  }
  const candidate = error as { statusCode?: unknown; code?: unknown; message?: unknown }
  if (
    typeof candidate?.statusCode === 'number' &&
    candidate.statusCode >= 400 &&
    candidate.statusCode < 500
  ) {
    return {
      status: candidate.statusCode,
      body: {
        error: {
          code: typeof candidate.code === 'string' ? candidate.code : 'BAD_REQUEST',
          message: typeof candidate.message === 'string' ? candidate.message : 'Bad request',
        },
      },
    }
  }
  console.error(`[edge-api] ${method} ${path} failed:`, error)
  return {
    status: 500,
    body: { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
  }
}

/** 最小路由容器；通过 `register` 支持 Fastify 插件式前缀挂载与作用域 hook。 */
export class EdgeApp {
  private readonly core: {
    routes: RegisteredRoute[]
    decorators: Record<string, unknown>
    errorHandler?: (error: unknown, request: EdgeRequest, reply: EdgeReply) => void
    notFoundHandler?: (request: EdgeRequest, reply: EdgeReply) => void
  }
  private readonly prefix: string
  private readonly hooks: Hook[];
  [key: string]: unknown

  constructor(core?: EdgeApp['core'], prefix = '', hooks: Hook[] = []) {
    this.core = core ?? { routes: [], decorators: {} }
    this.prefix = prefix
    this.hooks = hooks
    if (core !== undefined) {
      for (const [name, value] of Object.entries(core.decorators)) {
        if (!(name in this)) {
          this[name] = value
        }
      }
    }
  }

  private addRoute(
    method: string,
    path: string,
    optionsOrHandler: RouteOptions | Handler,
    maybeHandler?: Handler,
  ): void {
    const options: RouteOptions =
      typeof optionsOrHandler === 'function' ? {} : (optionsOrHandler ?? {})
    const handler = typeof optionsOrHandler === 'function' ? optionsOrHandler : maybeHandler
    if (handler === undefined) throw new Error(`Route ${method} ${path} is missing a handler`)
    const preHandlers =
      options.preHandler === undefined
        ? []
        : Array.isArray(options.preHandler)
          ? options.preHandler
          : [options.preHandler]
    const fullPath = joinRoutePath(this.prefix, path)
    const { pattern, paramNames } = compilePattern(fullPath)
    const staticSegments = fullPath
      .split('/')
      .filter((segment) => segment !== '' && !segment.startsWith(':')).length
    const route: RegisteredRoute = {
      method: method.toUpperCase(),
      plainPath: fullPath,
      staticSegments,
      pattern,
      paramNames,
      hooks: [...this.hooks, ...preHandlers],
      handler,
      bodyLimit:
        typeof options.bodyLimit === 'number' ? options.bodyLimit : DEFAULT_BODY_LIMIT_BYTES,
    }
    // 支持覆盖已注册路由（例如边缘对话处理器覆盖原 DSH 路由），而不是产生重复匹配。
    const existingIndex = this.core.routes.findIndex(
      (item) => item.method === route.method && item.plainPath === route.plainPath,
    )
    if (existingIndex >= 0) {
      this.core.routes[existingIndex] = route
    } else {
      this.core.routes.push(route)
    }
  }

  get(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('GET', path, optionsOrHandler, handler)
  }

  post(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('POST', path, optionsOrHandler, handler)
  }

  put(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('PUT', path, optionsOrHandler, handler)
  }

  patch(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('PATCH', path, optionsOrHandler, handler)
  }

  delete(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('DELETE', path, optionsOrHandler, handler)
  }

  head(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('HEAD', path, optionsOrHandler, handler)
  }

  options(path: string, optionsOrHandler: RouteOptions | Handler, handler?: Handler): void {
    this.addRoute('OPTIONS', path, optionsOrHandler, handler)
  }

  addHook(name: string, hook: Hook): void {
    if (name === 'preHandler') {
      this.hooks.push(hook)
    }
  }

  decorate(name: string, value: unknown): void {
    this.core.decorators[name] = value
    this[name] = value
  }

  setErrorHandler(handler: (error: unknown, request: EdgeRequest, reply: EdgeReply) => void): void {
    this.core.errorHandler = handler
  }

  setNotFoundHandler(handler: (request: EdgeRequest, reply: EdgeReply) => void): void {
    this.core.notFoundHandler = handler
  }

  async register(plugin: (app: EdgeApp) => unknown, options?: { prefix?: string }): Promise<void> {
    const child = new EdgeApp(this.core, joinPrefix(this.prefix, options?.prefix), [])
    await plugin(child)
  }

  private findRoute(
    method: string,
    path: string,
  ): { route: RegisteredRoute; params: Record<string, string> } | undefined {
    const requestPath = normalizePath(path)
    let best:
      | { route: RegisteredRoute; params: Record<string, string>; score: number; index: number }
      | undefined
    for (let index = 0; index < this.core.routes.length; index += 1) {
      const route = this.core.routes[index]
      if (route === undefined || route.method !== method) continue
      const match = route.pattern.exec(requestPath)
      if (match === null) continue
      const score = route.staticSegments * 1000 + route.plainPath.length
      if (
        best !== undefined &&
        (score < best.score || (score === best.score && index < best.index))
      ) {
        continue
      }
      const params: Record<string, string> = {}
      route.paramNames.forEach((name, paramIndex) => {
        const raw = match[paramIndex + 1] ?? ''
        try {
          params[name] = decodeURIComponent(raw)
        } catch {
          params[name] = raw
        }
      })
      best = { route, params, score, index }
    }
    return best === undefined ? undefined : { route: best.route, params: best.params }
  }

  private writeResponse(response: ServerResponse, request: EdgeRequest, reply: EdgeReply): void {
    const headers = new Headers()
    if (reply.origin !== undefined && reply.corsEnabled) {
      headers.set('access-control-allow-origin', reply.origin)
      headers.set('access-control-allow-credentials', 'true')
      headers.append('vary', 'Origin')
    }
    for (const [name, value] of reply.headers) {
      headers.set(name, value)
    }
    const status = reply.statusCode
    const payload = reply.payload
    const isHead = request.method === 'HEAD'
    const noBody = payload === undefined || status === 204 || status === 304

    let body: Uint8Array | string | undefined
    if (!noBody) {
      if (typeof payload === 'string') {
        body = payload
        if (!headers.has('content-type')) headers.set('content-type', 'text/plain; charset=utf-8')
      } else if (payload instanceof Uint8Array) {
        body = payload
        if (!headers.has('content-type')) {
          headers.set('content-type', 'application/octet-stream')
        }
      } else {
        body = JSON.stringify(payload)
        if (!headers.has('content-type')) {
          headers.set('content-type', 'application/json; charset=utf-8')
        }
      }
      if (payload !== null && typeof payload === 'object' && !(payload instanceof Uint8Array)) {
        // JSON 响应的长度由运行时填充，避免与序列化后的实际字节数不一致。
      }
    }
    if (noBody && status === 204) {
      headers.delete('content-type')
      headers.delete('content-length')
    }
    const headerRecord: Record<string, string> = {}
    headers.forEach((value, name) => {
      headerRecord[name] = value
    })
    response.writeHead(status, headerRecord)
    if (isHead || body === undefined) {
      response.end()
    } else {
      response.end(body)
    }
  }

  /** 由 node:http 服务器调用，处理一次请求。 */
  async handleNode(incoming: IncomingMessage, response: ServerResponse): Promise<void> {
    const method = (incoming.method ?? 'GET').toUpperCase()
    const url = new URL(incoming.url ?? '/', 'http://localhost')
    const origin = typeof incoming.headers.origin === 'string' ? incoming.headers.origin : undefined
    const corsEnabled = origin !== undefined && originAllowed(origin)

    if (method === 'OPTIONS' && corsEnabled && origin !== undefined) {
      const requestedHeaders = incoming.headers['access-control-request-headers']
      response.writeHead(204, {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS',
        'access-control-allow-headers':
          typeof requestedHeaders === 'string' && requestedHeaders !== ''
            ? requestedHeaders
            : 'authorization,content-type,accept',
        'access-control-max-age': '86400',
        vary: 'Origin',
      })
      response.end()
      return
    }

    const found = this.findRoute(method, url.pathname)
    const logger = {
      info: (...args: unknown[]) => console.log('[edge-api]', ...args),
      warn: (...args: unknown[]) => console.warn('[edge-api]', ...args),
      error: (...args: unknown[]) => console.error('[edge-api]', ...args),
      debug: (...args: unknown[]) => console.debug('[edge-api]', ...args),
    }
    const request: EdgeRequest = {
      method,
      url: incoming.url ?? '/',
      headers: incoming.headers,
      params: found?.params ?? {},
      query: parseQuery(url.searchParams),
      body: undefined,
      ip: clientIp(incoming),
      log: logger,
    }
    const reply = new EdgeReply(response, origin, corsEnabled)

    try {
      if (found === undefined) {
        const notFoundHandler = this.core.notFoundHandler
        if (notFoundHandler !== undefined) {
          await notFoundHandler(request, reply)
        } else {
          reply.code(404).send({
            error: {
              code: 'NOT_FOUND',
              message: `Route ${method} ${url.pathname} not found`,
            },
          })
        }
        this.writeResponse(response, request, reply)
        return
      }

      request.body = await readBody(incoming, found.route.bodyLimit)

      for (const hook of found.route.hooks) {
        await hook(request, reply)
        if (reply.sent || reply.hijacked) break
      }

      if (!reply.sent && !reply.hijacked) {
        const result = await found.route.handler(request, reply)
        if (!reply.sent && !reply.hijacked) {
          if (result instanceof EdgeReply || result === reply) {
            if (!reply.sent) reply.send()
          } else {
            reply.send(result)
          }
        }
      }

      if (reply.hijacked) {
        // SSE 等流式处理器自行写入 reply.raw；此处不再触碰响应。
        return
      }
      this.writeResponse(response, request, reply)
    } catch (error) {
      if (response.headersSent) {
        if (!response.writableEnded) response.end()
        return
      }
      const { status, body } = errorBody(error, method, url.pathname)
      const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' }
      if (corsEnabled && origin !== undefined) {
        headers['access-control-allow-origin'] = origin
        headers['access-control-allow-credentials'] = 'true'
        headers.vary = 'Origin'
      }
      response.writeHead(status, headers)
      response.end(JSON.stringify(body))
    }
  }
}
