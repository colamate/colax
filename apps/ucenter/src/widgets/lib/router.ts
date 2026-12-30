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
