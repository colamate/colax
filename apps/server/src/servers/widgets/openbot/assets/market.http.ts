/**
 * @name market.http.ts
 * @description 资产市场上游请求：超时、大小限制、错误映射与短期缓存。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError } from '@common/libs/app-error.js'

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024
const CACHE_TTL_MS = 30_000
const CACHE_MAX_ENTRIES = 64

interface CacheEntry {
  readonly expiresAt: number
  readonly value: unknown
}

const cache = new Map<string, CacheEntry>()

export interface MarketFetchOptions {
  readonly headers?: Record<string, string>
  readonly timeoutMs?: number
  readonly maxBytes?: number
}

async function readLimited(response: Response, maxBytes: number): Promise<string> {
  const body = response.body
  if (body === null) {
    const text = await response.text()
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new AppError(502, 'MARKET_UPSTREAM_FAILED', '市场服务返回内容过大')
    }
    return text
  }
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value !== undefined) {
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined)
          throw new AppError(502, 'MARKET_UPSTREAM_FAILED', '市场服务返回内容过大')
        }
        chunks.push(value)
      }
    }
  } finally {
    reader.releaseLock()
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

/**
 * 请求市场上游文本；网络/超时错误映射为 502，非 2xx 状态原样返回给调用方按场景处理。
 *
 * @param url 上游地址（仅来自服务端配置与已校验的仓库/技能坐标）
 * @param options 请求头、超时与响应大小上限
 * @returns HTTP 状态码与响应文本
 * @throws {AppError} 网络失败、超时或响应超过上限时抛出 502 MARKET_UPSTREAM_FAILED
 */
export async function fetchMarketText(
  url: string,
  options: MarketFetchOptions = {},
): Promise<{ status: number; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json, text/plain;q=0.9, */*;q=0.1',
        ...options.headers,
      },
      signal: controller.signal,
    })
    const text = await readLimited(response, options.maxBytes ?? DEFAULT_MAX_BYTES)
    return { status: response.status, text }
  } catch (error) {
    if (error instanceof AppError) throw error
    if (controller.signal.aborted) {
      throw new AppError(504, 'MARKET_UPSTREAM_TIMEOUT', '市场服务请求超时，请稍后重试')
    }
    throw new AppError(
      502,
      'MARKET_UPSTREAM_FAILED',
      error instanceof Error ? `市场服务请求失败：${error.message}` : '市场服务请求失败',
    )
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 请求市场上游 JSON 并解析；非 2xx 或非法 JSON 抛出 502。
 *
 * @param url 上游地址
 * @param options 请求配置
 * @returns 解析后的 JSON 值
 * @throws {AppError} 上游失败或 JSON 非法时抛出
 */
export async function fetchMarketJson<T>(
  url: string,
  options: MarketFetchOptions = {},
): Promise<T> {
  const { status, text } = await fetchMarketText(url, options)
  if (status < 200 || status >= 300) {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', `市场服务返回 HTTP ${status}`)
  }
  try {
    return JSON.parse(text) as T
  } catch {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', '市场服务返回了非法 JSON')
  }
}

/**
 * 带 30 秒短期缓存的 JSON 请求，减少对上游搜索接口的重复访问。
 *
 * @param url 上游地址
 * @param options 请求配置
 * @returns 解析后的 JSON 值
 */
export async function cachedMarketJson<T>(
  url: string,
  options: MarketFetchOptions = {},
): Promise<T> {
  const now = Date.now()
  const cached = cache.get(url)
  if (cached !== undefined && cached.expiresAt > now) {
    return cached.value as T
  }
  const value = await fetchMarketJson<T>(url, options)
  cache.set(url, { expiresAt: now + CACHE_TTL_MS, value })
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value as string | undefined
    if (oldest === undefined) break
    cache.delete(oldest)
  }
  return value
}

/** 清空市场搜索缓存（测试与手动刷新使用）。 */
export function clearMarketCache(): void {
  cache.clear()
}
