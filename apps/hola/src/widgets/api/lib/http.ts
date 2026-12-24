/**
 * @name http.ts
 * @description 统一 API 错误：携带稳定错误码与 HTTP 状态，供调用方区分网络/鉴权/业务失败。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { platform } from '@widget/platform'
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
 * 发送一次原始请求并解析 JSON 包络，不做鉴权刷新与业务处理。
 *
 * @param path 以 `/` 开头的服务端路径
 * @param init fetch 配置；body 为 JSON 字符串时自动补 content-type
 * @param token 可选 access token；有值时写入 Authorization
 * @returns 解析后的响应体；204 返回 undefined
 * @throws {ApiError} 网络不可达（status=0）或响应非 2xx 时抛出
 */
export async function rawWithBase<T>(
  base: string,
  path: string,
  init: RequestInit,
  token?: string,
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('accept', 'application/json')
  if (init.body !== undefined) headers.set('content-type', 'application/json')
  if (token !== undefined) headers.set('authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${base.replace(/\/+$/, '')}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }
  if (response.status === 204) return undefined as T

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
 * 向当前业务 Server 发送原始请求（云模式下为云端，本地模式下为本机 SQLite Server）。
 *
 * @param path 以 `/` 开头的服务端路径
 * @param init fetch 配置；body 为 JSON 字符串时自动补 content-type
 * @param token 可选 access token；有值时写入 Authorization
 * @returns 解析后的响应体；204 返回 undefined
 * @throws {ApiError} 网络不可达（status=0）或响应非 2xx 时抛出
 */
export function raw<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  return rawWithBase(platform.apiBase, path, init, token)
}

/**
 * 向云端 Server 发送请求；注册/登录/刷新/登出在云模式与本地模式下都走云端。
 *
 * @param path 以 `/` 开头的服务端路径
 * @param init fetch 配置
 * @param token 可选 access token
 * @returns 解析后的响应体
 * @throws {ApiError} 网络不可达或响应非 2xx 时抛出
 */
export function rawCloud<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  return rawWithBase(platform.cloudApiBase, path, init, token)
}
