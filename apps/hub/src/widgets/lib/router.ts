/**
 * @name router.ts
 * @description Hub 轻量客户端路由：路径分发、站内跳转与登录落地白名单。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

import { ucenterLoginUrl } from '@common/config/session'

/** 站内路径描述，覆盖 Hub 所有页面。 */
export type HubRoute =
  | { name: 'catalog' }
  | { name: 'asset'; id: string }
  | { name: 'me' }
  | { name: 'asset-new' }
  | { name: 'asset-edit'; id: string }
  | { name: 'reviews'; assetId?: string }
  | { name: 'requirements' }
  | { name: 'requirement'; id: string }
  | { name: 'not-found' }

/**
 * 规范化站内跳转目标，拒绝外链、协议相对 URL 与反斜杠绕过。
 *
 * @param raw 原始目标
 * @param fallback 非法时的兜底路径
 * @returns 以单个 `/` 开头的站内路径
 */
export function safeRedirectTarget(raw: string | null | undefined, fallback = '/'): string {
  if (raw === null || raw === undefined) return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback
  }
  return trimmed
}

/**
 * 判断登录跳转目标主机是否属于受信任域名或本机地址。
 *
 * @param hostname 目标主机名
 * @param currentHostname 当前页面主机名
 * @returns 允许落地时返回 true
 */
export function isAllowedTargetHost(hostname: string, currentHostname: string): boolean {
  const host = hostname.toLowerCase()
  if (currentHostname !== '' && host === currentHostname.toLowerCase()) return true
  if (host === '127.0.0.1' || host === 'localhost') return true
  return host === 'colamuse.com' || host.endsWith('.colamuse.com')
}

/**
 * 解析登录页 `target`：允许站内路径、colamuse.com 子域与本机地址，拒绝外链与危险协议。
 *
 * @param raw 原始 target 参数
 * @param fallback 非法或缺失时的默认站内路径
 * @returns 合法的站内路径或绝对 http(s) 地址
 */
export function resolveLoginTarget(raw: string | null | undefined, fallback = '/'): string {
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
  const current = typeof location === 'undefined' ? '' : location.hostname
  if (!isAllowedTargetHost(url.hostname, current)) return fallback
  return url.href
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

/**
 * 解析 Hub 前端路径为页面描述。
 *
 * @param pathname 当前路径
 * @returns 页面路由描述
 */
export function parseRoute(pathname: string): HubRoute {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return { name: 'catalog' }
  if (path === '/me') return { name: 'me' }
  if (path === '/me/assets/new') return { name: 'asset-new' }
  if (path === '/reviews') return { name: 'reviews' }
  if (path === '/requirements') return { name: 'requirements' }

  const assetEdit = /^\/me\/assets\/([^/]+)\/edit$/.exec(path)
  if (assetEdit?.[1] !== undefined)
    return { name: 'asset-edit', id: decodeURIComponent(assetEdit[1]) }

  const assetDetail = /^\/assets\/([^/]+)$/.exec(path)
  if (assetDetail?.[1] !== undefined)
    return { name: 'asset', id: decodeURIComponent(assetDetail[1]) }

  const reviewDetail = /^\/reviews\/([^/]+)$/.exec(path)
  if (reviewDetail?.[1] !== undefined) {
    return { name: 'reviews', assetId: decodeURIComponent(reviewDetail[1]) }
  }

  const requirementDetail = /^\/requirements\/([^/]+)$/.exec(path)
  if (requirementDetail?.[1] !== undefined) {
    return { name: 'requirement', id: decodeURIComponent(requirementDetail[1]) }
  }
  return { name: 'not-found' }
}

/**
 * 引导未登录用户前往用户中心登录并保留落地地址。
 *
 * @param target 登录成功后回跳的 Hub 路径
 * @returns 无返回值；会触发整页跳转
 */
export function redirectToUserLogin(target: string): void {
  window.location.assign(ucenterLoginUrl(resolveLoginTarget(target, '/')))
}

/** 订阅浏览器路径与查询串变化，驱动根组件切换页面。 */
export function useRoute(): { pathname: string; search: string } {
  const [route, setRoute] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }))
  useEffect(() => {
    const sync = () =>
      setRoute({ pathname: window.location.pathname, search: window.location.search })
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  return route
}
