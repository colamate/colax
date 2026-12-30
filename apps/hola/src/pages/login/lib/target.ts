/**
 * @name target.ts
 * @description 登录页 `target` 成功落地地址的解析、校验与跳转（仅允许站内与 colamuse.com / 本机地址）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

const LOGIN_TARGET_STORAGE_KEY = 'colax.hola.login-target.v1'

function isAllowedHost(hostname: string, currentHostname: string): boolean {
  if (currentHostname !== '' && hostname === currentHostname) return true
  if (hostname === '127.0.0.1' || hostname === 'localhost') return true
  return hostname === 'colamuse.com' || hostname.endsWith('.colamuse.com')
}

/**
 * 规范化登录成功后的落地地址，拒绝外链、协议相对 URL 与危险协议以防开放重定向。
 *
 * @param raw 原始 target 字符串
 * @param currentOrigin 当前页面 origin，默认取 window.location.origin
 * @returns 合法的相对路径或绝对 http(s) 地址；不合法时返回 undefined
 */
export function normalizeLoginTarget(
  raw: string | null | undefined,
  currentOrigin?: string,
): string | undefined {
  if (raw === null || raw === undefined) return undefined
  const trimmed = raw.trim()
  if (trimmed === '') return undefined
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return undefined
    return trimmed
  }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return undefined
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  const origin =
    currentOrigin ?? (typeof window === 'undefined' ? '' : window.location.origin)
  let currentHostname = ''
  if (origin !== '') {
    try {
      currentHostname = new URL(origin).hostname
    } catch {
      currentHostname = ''
    }
  }
  if (!isAllowedHost(url.hostname, currentHostname)) return undefined
  return url.href
}

/**
 * 从当前登录页 URL 查询串读取并校验 `target` 参数。
 *
 * @param search 查询串，默认取 window.location.search
 * @returns 合法 target 或 undefined
 */
export function readLoginTarget(search?: string): string | undefined {
  if (typeof window === 'undefined' && search === undefined) return undefined
  const query = new URLSearchParams(search ?? window.location.search)
  return normalizeLoginTarget(query.get('target'))
}

/**
 * 读取并清理当前 URL 中的 `target` 参数，避免登录成功后残留。
 *
 * @returns 合法 target 或 undefined
 */
export function consumeLoginTarget(): string | undefined {
  if (typeof window === 'undefined') return undefined
  const target = readLoginTarget()
  const url = new URL(window.location.href)
  if (url.searchParams.has('target')) {
    url.searchParams.delete('target')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }
  return target
}

/**
 * 记住登录过程中的 target（OAuth 跳转跨页面时保存在 sessionStorage）。
 *
 * @param target 已校验的 target 地址或 undefined
 */
export function rememberLoginTarget(target: string | undefined): void {
  if (typeof window === 'undefined') return
  try {
    if (target === undefined) window.sessionStorage.removeItem(LOGIN_TARGET_STORAGE_KEY)
    else window.sessionStorage.setItem(LOGIN_TARGET_STORAGE_KEY, target)
  } catch {
    // 隐私模式可能禁用 sessionStorage，忽略即可。
  }
}

/**
 * 取出并清除 OAuth 流程中记住的 target。
 *
 * @returns 合法 target 或 undefined
 */
export function takeRememberedLoginTarget(): string | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    const stored = window.sessionStorage.getItem(LOGIN_TARGET_STORAGE_KEY)
    window.sessionStorage.removeItem(LOGIN_TARGET_STORAGE_KEY)
    return normalizeLoginTarget(stored)
  } catch {
    return undefined
  }
}

/**
 * 登录成功后跳转到 target：同源地址用 History API 落地，跨域白名单地址整页跳转。
 *
 * @param target 已校验的 target 地址或 undefined
 */
export function applyLoginTarget(target: string | undefined): void {
  if (typeof window === 'undefined' || target === undefined) return
  if (target.startsWith('/')) {
    window.history.replaceState(null, '', target)
    return
  }
  const url = new URL(target)
  if (url.origin === window.location.origin) {
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    return
  }
  window.location.assign(url.href)
}
