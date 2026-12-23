/**
 * @name http.ts
 * @description 统一 API 错误：携带稳定错误码与 HTTP 状态，供调用方区分网络/鉴权/业务失败。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiBase } from '@common/config/api'
import type { ErrorBody } from '@widget/api/interface/common'

/** 统一 API 错误：携带稳定错误码与 HTTP 状态，供调用方区分网络/鉴权/业务失败。 */
export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

/**
 * 发送一次 JSON 请求并解析包络；token 由调用方显式传入。
 *
 * @param path 以 `/` 开头的服务端路径
 * @param init fetch 配置
 * @param token 可选 access token；有值时写入 Authorization
 * @returns 解析后的响应体；204 返回 undefined
 * @throws {ApiError} 网络不可达（status=0）或响应非 2xx 时抛出
 */
export async function request<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init.headers)
  // GET/DELETE 没有请求体时不发送 JSON content-type，避免 Fastify 拒绝空 JSON 体。
  if (init.body !== undefined && init.body !== null) {
    headers.set('content-type', 'application/json')
  }
  headers.set('accept', 'application/json')
  if (token !== undefined) {
    headers.set('authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }

  if (response.status === 204) {
    return undefined as unknown as T
  }

  const text = await response.text()
  let body: unknown = null
  if (text.length > 0) {
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
  }

  if (!response.ok) {
    const error = (body as ErrorBody | null)?.error
    throw new ApiError(
      error?.code ?? 'HTTP_ERROR',
      error?.message ?? `请求失败（HTTP ${response.status}）`,
      response.status,
    )
  }

  return body as T
}

/**
 * 拼接查询串，跳过 undefined 与空字符串。
 *
 * @param params 查询参数键值
 * @returns 以 `?` 开头的查询串；无有效参数时返回空字符串
 */
export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value))
    }
  }
  const result = search.toString()
  return result.length === 0 ? '' : `?${result}`
}
