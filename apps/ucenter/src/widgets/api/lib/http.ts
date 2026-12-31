/**
 * @name http.ts
 * @description 同源 API 请求封装：Bearer 注入、401 刷新重试与统一错误对象。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { errorMessage } from '@common/config/errors'

import { clearAuth, readAuth, writeAuth, type AuthSession } from './session'

/** 所有前端请求统一的同源 API 前缀。 */
export const API_BASE = '/colax-api'

/** 带稳定错误码的 API 异常。 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(status: number, code: string | undefined, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }

  /** 面向用户的中文提示。 */
  get displayMessage(): string {
    return errorMessage(this.code, this.message)
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 是否附带 Bearer 并在 401 时刷新重试；默认 true。 */
  auth?: boolean
  /** 自定义请求头（例如 OAuth 绑定所需的 Cookie 由浏览器自动携带）。 */
  headers?: Record<string, string>
}

interface ErrorBody {
  error?: { code?: string; message?: string }
  message?: string
}

async function parseError(response: Response): Promise<ApiError> {
  let body: ErrorBody = {}
  try {
    body = (await response.json()) as ErrorBody
  } catch {
    // 上游非 JSON 响应时保留默认提示。
  }
  return new ApiError(
    response.status,
    body.error?.code,
    body.error?.message ?? body.message ?? errorMessage(undefined),
  )
}

async function refreshSession(current: AuthSession): Promise<AuthSession | undefined> {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    })
    if (!response.ok) return undefined
    const data = (await response.json()) as {
      tokens?: { accessToken: string; refreshToken: string }
    }
    if (!data.tokens?.accessToken || !data.tokens?.refreshToken) return undefined
    const next: AuthSession = {
      ...current,
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    }
    writeAuth(next)
    return next
  } catch {
    return undefined
  }
}

async function send<T>(
  path: string,
  options: ApiRequestOptions,
  session: AuthSession | undefined,
): Promise<T> {
  const headers: Record<string, string> = { ...options.headers }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.auth !== false && session !== undefined) {
    headers.authorization = `Bearer ${session.accessToken}`
  }
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', errorMessage('NETWORK_ERROR'))
  }
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/**
 * 发起同源 API 请求；受保护接口在 401 时自动刷新令牌并重试一次。
 *
 * @param path 以 `/` 开头的业务路径，例如 `/me`
 * @param options 请求方法、JSON body 与鉴权开关
 * @returns 解析后的 JSON；204 返回 undefined
 * @throws 失败时抛出带 `code` 与 `status` 的 ApiError
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false
  const initial = useAuth ? readAuth() : undefined
  try {
    return await send<T>(path, options, initial)
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      !useAuth ||
      initial === undefined
    ) {
      throw error
    }
    const refreshed = await refreshSession(initial)
    if (refreshed === undefined) {
      clearAuth()
      throw new ApiError(401, 'UNAUTHORIZED', errorMessage('UNAUTHORIZED'))
    }
    return send<T>(path, options, refreshed)
  }
}
