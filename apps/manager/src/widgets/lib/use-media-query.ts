/**
 * @name use-media-query.ts
 * @description SSR 安全的媒体查询 hook：响应式布局与移动端表格操作列共用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { useEffect, useState } from 'react'

/** 订阅媒体查询结果，窗口变化时自动更新。 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const listener = (event: MediaQueryListEvent): void => setMatches(event.matches)
    list.addEventListener('change', listener)
    return () => list.removeEventListener('change', listener)
  }, [query])
  return matches
}

/** 与管理端移动端断点保持一致（<=767px）。 */
export function useIsMobile(): boolean {
  return useMediaQuery('(max-width: 767px)')
}
