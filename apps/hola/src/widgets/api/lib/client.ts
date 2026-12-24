/**
 * @name client.ts
 * @description 带登录态的请求：自动附加 access token，401 时用 refresh token 续期一次。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { platform } from '@widget/platform'
import type { AuthState, AuthTokens } from '@widget/api/interface/auth'
import type { ChatFrame } from '@widget/api/interface/sessions'
import { clearAuth, notifyAuthExpired, readAuth, writeAuth } from '@widget/api/lib/auth-session'
import { ApiError, raw, rawCloud } from '@widget/api/lib/http'

let refreshing: Promise<AuthState | undefined> | undefined

async function refresh(current: AuthState): Promise<AuthState | undefined> {
  if (refreshing !== undefined) return refreshing
  refreshing = (async () => {
    try {
      const body = await rawCloud<{ tokens: AuthTokens }>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      })
      const next: AuthState = {
        ...current,
        accessToken: body.tokens.accessToken,
        refreshToken: body.tokens.refreshToken,
      }
      writeAuth(next)
      return next
    } catch {
      return undefined
    } finally {
      refreshing = undefined
    }
  })()
  return refreshing
}

/**
 * 带登录态的请求：自动附加 access token，401 时用 refresh token 续期一次。
 *
 * @param path 服务端路径
 * @param init fetch 配置，默认 GET
 * @param retried 内部使用，标记是否已重试，避免无限续期
 * @returns 解析后的响应体
 * @throws {ApiError} 续期失败或仍 401 时抛出 AUTH_EXPIRED，并清空本地登录态
 */
export async function request<T>(
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  const auth = readAuth()
  try {
    return await raw<T>(path, init, auth?.accessToken)
  } catch (error) {
    if (!retried && error instanceof ApiError && error.status === 401) {
      if (auth !== undefined) {
        const next = await refresh(auth)
        if (next !== undefined) return request<T>(path, init, true)
      }
      // 两个 token 都失效（或本就无会话）：清理本地状态，让外壳回到登录页。
      clearAuth()
      notifyAuthExpired()
      throw new ApiError('AUTH_EXPIRED', '登录已过期，请重新登录', 401)
    }
    throw error
  }
}

/**
 * 带登录态的二进制请求：自动附带 access token，401 时续期一次。
 *
 * @param path 服务端路径
 * @param retried 内部重试标记
 * @param errorLabel 非 2xx 时的错误文案前缀
 */
export async function requestBlob(
  path: string,
  retried = false,
  errorLabel = '文件读取失败',
): Promise<Blob> {
  const auth = readAuth()
  let response: Response
  try {
    response = await fetch(`${platform.apiBase}${path}`, {
      headers: auth === undefined ? {} : { authorization: `Bearer ${auth.accessToken}` },
    })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }
  if (response.status === 401) {
    if (!retried && auth !== undefined) {
      const next = await refresh(auth)
      if (next !== undefined) return requestBlob(path, true, errorLabel)
    }
    clearAuth()
    notifyAuthExpired()
    throw new ApiError('AUTH_EXPIRED', '登录已过期，请重新登录', 401)
  }
  if (!response.ok) {
    throw new ApiError('HTTP_ERROR', `${errorLabel}（HTTP ${response.status}）`, response.status)
  }
  return response.blob()
}

/**
 * 以 SSE 方式提交并逐帧回调；EventSource 无法携带 bearer token，故用 fetch 读流。
 *
 * @param path 服务端路径
 * @param body 可选 JSON 请求体
 * @param onFrame 每解析出一帧回调一次
 * @returns 流结束后 resolve
 * @throws {ApiError} 网络失败、401 或响应非 2xx/无 body 时抛出
 */
export async function postChatStream(
  path: string,
  body: string | undefined,
  onFrame: (frame: ChatFrame) => void,
  signal?: AbortSignal,
): Promise<void> {
  const auth = readAuth()
  let response: Response
  try {
    response = await fetch(`${platform.apiBase}${path}`, {
      method: 'POST',
      headers: {
        accept: 'text/event-stream',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(auth === undefined ? {} : { authorization: `Bearer ${auth.accessToken}` }),
      },
      ...(body === undefined ? {} : { body }),
      ...(signal === undefined ? {} : { signal }),
    })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }
  if (response.status === 401) {
    clearAuth()
    notifyAuthExpired()
    throw new ApiError('AUTH_EXPIRED', '登录已过期，请重新登录', 401)
  }
  if (!response.ok || response.body === null) {
    // 4xx 前置拦截会返回结构化中文错误；保留 code 让界面给出「去配置」。
    let code = 'CHAT_STREAM_FAILED'
    let message = `会话请求失败（HTTP ${response.status}）`
    const body = await response.text()
    if (body !== '') {
      try {
        const parsed = JSON.parse(body) as {
          error?: { code?: string; message?: string }
        }
        if (typeof parsed.error?.code === 'string') code = parsed.error.code
        if (typeof parsed.error?.message === 'string') message = parsed.error.message
      } catch {
        // 非 JSON 响应保留通用中文提示。
      }
    }
    throw new ApiError(code, message, response.status)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let boundary = buffer.indexOf('\n\n')
    while (boundary >= 0) {
      const chunk = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data:')) continue
        try {
          onFrame(JSON.parse(line.slice(5).trim()) as ChatFrame)
        } catch {
          // 单帧解析失败只跳过该帧，避免整轮对话中断。
        }
      }
      boundary = buffer.indexOf('\n\n')
    }
  }
}
