/**
 * @name http.ts
 * @description 同源 API 请求封装：用户/管理员令牌隔离与统一中文错误对象。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { errorMessage } from '@common/config/errors'

import { readManagerSession, readUserSession } from './session'

/** 所有前端请求统一的同源 API 前缀。 */
export const API_BASE = '/colax-api'

/** 鉴权模式；`user` 走 colax.auth.v1，`manager` 走独立 JWT，禁止混用。 */
export type AuthMode = 'none' | 'user' | 'manager'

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

  /** 面向用户的中文提示，按错误码优先映射。 */
  get displayMessage(): string {
    return errorMessage(this.code, this.message || errorMessage(undefined))
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 默认 `none`；写操作按需显式声明 user 或 manager。 */
  auth?: AuthMode
}

interface ErrorBody {
  error?: { code?: string; message?: string }
  message?: string
}

function authHeader(mode: AuthMode): { authorization?: string; credentials: RequestCredentials } {
  if (mode === 'manager') {
    const manager = readManagerSession()
    // 管理员请求不携带用户 Cookie，避免两类身份混用。
    return {
      ...(manager === undefined ? {} : { authorization: `Bearer ${manager.accessToken}` }),
      credentials: 'omit',
    }
  }
  if (mode === 'user') {
    const user = readUserSession()
    return {
      ...(user === undefined ? {} : { authorization: `Bearer ${user.accessToken}` }),
      credentials: 'include',
    }
  }
  return { credentials: 'include' }
}

/**
 * 发起同源 API 请求，按鉴权模式附加正确的 Bearer 与 Cookie 策略。
 *
 * @param path 以 `/` 开头的业务路径，例如 `/hub/assets`
 * @param options 方法、JSON body 与鉴权模式
 * @returns 解析后的 JSON；204 返回 undefined
 * @throws 失败时抛出带 `status` 与 `code` 的 ApiError
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const mode = options.auth ?? 'none'
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  const auth = authHeader(mode)
  if (auth.authorization !== undefined) headers.authorization = auth.authorization

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: auth.credentials,
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', errorMessage('NETWORK_ERROR'))
  }

  if (!response.ok) {
    let body: ErrorBody = {}
    try {
      body = (await response.json()) as ErrorBody
    } catch {
      // 非 JSON 响应保留默认文案。
    }
    throw new ApiError(
      response.status,
      body.error?.code,
      body.error?.message ?? body.message ?? errorMessage(undefined),
    )
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}
