/**
 * @name asset.source.ts
 * @description 资产导入来源解析：URL 安全校验、大小限制与文本拉取。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError, badRequest } from '@common/libs/app-error.js'
import { MAX_IMPORT_BYTES, type AssetRuntimeSurface } from '@widget/openbot/assets/asset.runtime.js'

const MAX_REDIRECTS = 3
const FETCH_TIMEOUT_MS = 15_000

/**
 * 判断主机名是否指向本机、内网或链路本地地址。
 * 云端额外拦截 RFC1918 / CGNAT 私网段；本地允许非回环内网（如局域网服务）。
 *
 * @param hostname URL 主机名
 * @param surface 运行端
 * @returns 是否属于禁止访问的主机
 */
export function isPrivateHost(hostname: string, surface: AssetRuntimeSurface): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === '' || host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === '::1' || host === '::' || host === '0.0.0.0') return true
  if (
    host.includes(':') &&
    (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd'))
  ) {
    return true
  }
  if (host === '169.254.169.254' || host.startsWith('169.254.')) return true
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4 !== null) {
    const first = Number(ipv4[1])
    const second = Number(ipv4[2])
    if (first === 127 || first === 0 || first >= 224) return true
    if (
      first === 10 ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    ) {
      return surface === 'cloud'
    }
    if (first === 100 && second >= 64 && second <= 127) return surface === 'cloud'
  }
  return false
}

/**
 * 校验导入 URL 并拒绝危险协议/凭据/内网目标。
 *
 * @param raw 用户输入的 URL
 * @param surface 运行端（云端额外拦截私网地址）
 * @returns 规范化后的 URL 对象
 * @throws {AppError} 地址非法时抛出 400
 */
export function validateImportUrl(raw: string, surface: AssetRuntimeSurface): URL {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw badRequest('导入地址不是合法 URL', 'ASSET_URL_INVALID')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw badRequest('导入地址仅支持 http/https', 'ASSET_URL_INVALID')
  }
  if (url.username !== '' || url.password !== '') {
    throw badRequest('导入地址不能包含用户名或密码', 'ASSET_URL_INVALID')
  }
  if (isPrivateHost(url.hostname, surface)) {
    throw badRequest('导入地址指向本机或内网，已拒绝访问', 'ASSET_URL_FORBIDDEN')
  }
  return url
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? Number.NaN)
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw badRequest('导入内容超过大小限制', 'ASSET_IMPORT_TOO_LARGE')
  }
  const body = response.body
  if (body === null) {
    const text = await response.text()
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw badRequest('导入内容超过大小限制', 'ASSET_IMPORT_TOO_LARGE')
    }
    return text
  }
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value !== undefined) {
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        throw badRequest('导入内容超过大小限制', 'ASSET_IMPORT_TOO_LARGE')
      }
      chunks.push(value)
    }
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
 * 拉取 URL 导入内容：限制重定向次数、超时与响应体积。
 *
 * @param rawUrl 用户输入地址
 * @param surface 运行端
 * @returns 文本内容与最终地址
 * @throws {AppError} 地址非法、请求失败、超时或内容超限时抛出
 */
export async function fetchAssetSource(
  rawUrl: string,
  surface: AssetRuntimeSurface,
): Promise<{ text: string; finalUrl: string }> {
  let current = validateImportUrl(rawUrl, surface)
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    let response: Response
    try {
      response = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { accept: 'application/json, text/markdown, text/plain;q=0.9, */*;q=0.1' },
      })
    } catch (error) {
      if (controller.signal.aborted) {
        throw new AppError(400, 'ASSET_URL_TIMEOUT', '导入地址请求超时')
      }
      throw badRequest(
        error instanceof Error ? `导入地址请求失败：${error.message}` : '导入地址请求失败',
        'ASSET_URL_FETCH_FAILED',
      )
    } finally {
      clearTimeout(timer)
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (location === null) {
        throw badRequest('导入地址重定向缺少目标', 'ASSET_URL_FETCH_FAILED')
      }
      if (redirect === MAX_REDIRECTS) {
        throw badRequest('导入地址重定向次数过多', 'ASSET_URL_FETCH_FAILED')
      }
      current = validateImportUrl(new URL(location, current).toString(), surface)
      continue
    }
    if (!response.ok) {
      throw badRequest(`导入地址返回 HTTP ${response.status}`, 'ASSET_URL_FETCH_FAILED')
    }
    const text = await readLimitedText(response, MAX_IMPORT_BYTES)
    return { text, finalUrl: `${current.origin}${current.pathname}` }
  }
  throw badRequest('导入地址请求失败', 'ASSET_URL_FETCH_FAILED')
}

/**
 * 尝试解析文本为 JSON；失败返回 undefined。
 *
 * @param text 原始文本
 * @returns 解析结果或 undefined
 */
export function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}
