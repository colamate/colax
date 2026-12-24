/**
 * @name index.ts
 * @description Alpha Admin Cloudflare Worker：托管管理端 SPA 并同源反代 `/colax-api/*`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 同源 API 前缀；与 Manager 的 `apiBase` 保持一致。 */
export const API_PREFIX = '/colax-api'

/** 静态资源绑定；`wrangler.jsonc` 的 `assets.binding` 会注入该对象。 */
export interface AssetFetcher {
  fetch(request: Request): Promise<Response>
}

export interface ManagerWorkerEnv {
  ASSETS: AssetFetcher
  /** 云端 Server 基地址（例如 `https://api.colamuse.com`）；为空时 API 返回 503。 */
  API_ORIGIN?: string
}

/**
 * 判断请求路径是否归属同源 API 前缀。
 *
 * @param pathname URL 路径
 * @returns 命中 `/colax-api` 或其子路径时返回 true
 */
export function isApiPath(pathname: string): boolean {
  return pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`)
}

/**
 * 将 `/colax-api/*` 映射为云端 Server 的实际目标地址。
 *
 * @param pathname 浏览器请求路径（以 `/` 开头）
 * @param search 查询字符串（含 `?`，可为空字符串）
 * @param origin Worker 变量 `API_ORIGIN`；必须为不含凭据的 http/https 地址
 * @returns 合法且前缀匹配时返回上游 URL；未配置或非法时返回 undefined
 */
export function resolveApiTarget(
  pathname: string,
  search: string,
  origin: string | undefined,
): string | undefined {
  if (!isApiPath(pathname)) return undefined
  const base = (origin ?? '').trim().replace(/\/+$/, '')
  if (base === '') return undefined

  let parsed: URL
  try {
    parsed = new URL(base)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
  if (parsed.username !== '' || parsed.password !== '') return undefined

  const basePath = parsed.pathname.replace(/\/+$/, '')
  const rest = pathname.slice(API_PREFIX.length) || '/'
  return `${parsed.origin}${basePath}${rest}${search}`
}

function apiError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

async function proxyToApi(request: Request, target: string): Promise<Response> {
  const headers = new Headers(request.headers)
  headers.delete('host')
  const init: RequestInit = { method: request.method, headers, redirect: 'manual' }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body
  }

  let upstream: Response
  try {
    upstream = await fetch(target, init)
  } catch {
    return apiError(502, 'API_UNAVAILABLE', '无法连接 Alpha Admin 云端 Server，请稍后重试')
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: new Headers(upstream.headers),
  })
}

export default {
  async fetch(request: Request, env: ManagerWorkerEnv): Promise<Response> {
    const url = new URL(request.url)
    if (!isApiPath(url.pathname)) return env.ASSETS.fetch(request)

    const target = resolveApiTarget(url.pathname, url.search, env.API_ORIGIN)
    if (target === undefined) {
      return apiError(
        503,
        'API_NOT_CONFIGURED',
        'Alpha Admin 云端 Server 尚未配置（Worker 变量 API_ORIGIN）',
      )
    }
    return proxyToApi(request, target)
  },
}
