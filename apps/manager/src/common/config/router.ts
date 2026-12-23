/**
 * @name router.ts
 * @description 基于 History API 的轻量前端路由：同步 path/query 与浏览器前进后退。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

const NAVIGATION_EVENT = 'manager:locationchange'

export interface ManagerLocation {
  pathname: string
  search: string
}

function readLocation(): ManagerLocation {
  if (typeof window === 'undefined') {
    return { pathname: '/home', search: '' }
  }
  return { pathname: window.location.pathname, search: window.location.search }
}

/**
 * 跳转到指定 path + query，并通知所有路由订阅者。
 *
 * @param href 以 `/` 开头的完整路径（可含查询串）
 * @param options.replace 是否替换当前历史记录
 */
export function navigate(href: string, options: { replace?: boolean } = {}): void {
  if (typeof window === 'undefined') return
  const current = `${window.location.pathname}${window.location.search}`
  if (current === href) return
  if (options.replace === true) {
    window.history.replaceState(null, '', href)
  } else {
    window.history.pushState(null, '', href)
  }
  window.dispatchEvent(new Event(NAVIGATION_EVENT))
}

/**
 * 在当前路径上合并查询参数更新 URL；空值会从查询串中移除。
 *
 * @param updates 需要新增/覆盖/删除的查询键
 * @param options.replace 是否替换当前历史记录（筛选默认 replace）
 */
export function updateQuery(
  updates: Record<string, string | number | undefined | null>,
  options: { replace?: boolean } = { replace: true },
): void {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined || value === null || value === '') {
      params.delete(key)
    } else {
      params.set(key, String(value))
    }
  }
  const query = params.toString()
  navigate(`${window.location.pathname}${query === '' ? '' : `?${query}`}`, options)
}

/** 订阅浏览器地址栏变化（pushState / replaceState / popstate）。 */
export function useManagerLocation(): ManagerLocation {
  const [location, setLocation] = useState<ManagerLocation>(readLocation)
  useEffect(() => {
    const sync = (): void => setLocation(readLocation())
    window.addEventListener('popstate', sync)
    window.addEventListener(NAVIGATION_EVENT, sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener(NAVIGATION_EVENT, sync)
    }
  }, [])
  return location
}

/**
 * 解析当前查询串中的正整数页码。
 *
 * @param params 查询参数
 * @param fallback 默认页码
 */
export function pageParam(params: URLSearchParams, fallback = 1): number {
  const raw = Number(params.get('page'))
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : fallback
}
