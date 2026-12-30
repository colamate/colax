/**
 * @name router.ts
 * @description 轻量客户端路由：仅支持站内绝对路径跳转与返回目标校验。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

/**
 * 规范化 OAuth / 登录后的站内返回目标，拒绝外链与协议相对 URL 以防开放重定向。
 *
 * @param raw 原始 redirect 参数
 * @param fallback 非法时的默认目标
 * @returns 以单个 `/` 开头的站内路径
 */
export function safeRedirectTarget(raw: string | null | undefined, fallback = '/profile'): string {
  if (raw === null || raw === undefined) return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback
  }
  return trimmed
}

const LOGIN_TARGET_STORAGE_KEY = 'colax.ucenter.login-target.v1'

function isAllowedTargetHost(hostname: string, currentHostname: string): boolean {
  if (currentHostname !== '' && hostname === currentHostname) return true
  if (hostname === '127.0.0.1' || hostname === 'localhost') return true
  return hostname === 'colamuse.com' || hostname.endsWith('.colamuse.com')
}

/**
 * 解析登录页 `target`（优先）或 `redirect` 的成功落地地址，允许站内路径与
 * colamuse.com / 本机地址，拒绝外链与危险协议。
 *
 * @param raw 原始 target 或 redirect 参数
 * @param fallback 非法或缺失时的默认站内路径
 * @returns 合法的站内路径或绝对 http(s) 地址
 */
export function resolveLoginTarget(raw: string | null | undefined, fallback = '/profile'): string {
  if (raw === null || raw === undefined) return fallback
  const trimmed = raw.trim()
  if (trimmed === '') return fallback
  if (trimmed.startsWith('/')) return safeRedirectTarget(trimmed, fallback)
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return fallback
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return fallback
  const currentHostname = typeof location === 'undefined' ? '' : location.hostname
  if (!isAllowedTargetHost(url.hostname, currentHostname)) return fallback
  return url.href
}

/** 登录成功后按 target 落地：站内路径走 SPA 跳转，白名单跨域地址整页跳转。 */
export function landToLoginTarget(target: string): void {
  if (target.startsWith('/')) {
    navigate(target, true)
    return
  }
  window.location.assign(target)
}

/** OAuth 跳转前记住 target，回调落地页消费后跳转。 */
export function rememberLoginTarget(target: string): void {
  try {
    window.sessionStorage.setItem(LOGIN_TARGET_STORAGE_KEY, target)
  } catch {
    // 隐私模式可能禁用 sessionStorage。
  }
}

/** 取出并清除 OAuth 流程记住的 target。 */
export function takeRememberedLoginTarget(): string | undefined {
  try {
    const stored = window.sessionStorage.getItem(LOGIN_TARGET_STORAGE_KEY)
    window.sessionStorage.removeItem(LOGIN_TARGET_STORAGE_KEY)
    if (stored === null) return undefined
    const resolved = resolveLoginTarget(stored, '')
    return resolved === '' ? undefined : resolved
  } catch {
    return undefined
  }
}

/**
 * 站内跳转；使用 History API 避免整页重载。
 *
 * @param path 站内绝对路径
 * @param replace 是否替换当前历史记录
 * @returns 无返回值
 */
export function navigate(path: string, replace = false): void {
  const target = safeRedirectTarget(path, '/')
  if (replace) window.history.replaceState({}, '', target)
  else window.history.pushState({}, '', target)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

/** 订阅浏览器路径变化，驱动根组件切换页面。 */
export function usePathname(): string {
  const [pathname, setPathname] = useState(() => window.location.pathname)
  useEffect(() => {
    const sync = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  return pathname
}
