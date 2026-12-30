/**
 * @name oauth.ts
 * @description OAuth 回调票据与验证链接 token 的 URL 解析与清理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 回调落地 URL 中的一次性票据信息。 */
export interface OAuthCallbackTicket {
  readonly ticket: string
  readonly provider?: string
  readonly mode?: string
}

/**
 * 从当前 URL 的 hash 或 query 中读取 OAuth 票据。
 *
 * `/auth/callback#ticket=...` 由 OAuth 回调落地页产生；同时兼容 query 形式，
 * 让桌面 WebView 与直接回跳都能完成票据兑换。
 *
 * @param href 完整 URL 字符串，默认取当前页面地址
 * @returns 票据非空时返回回调信息，否则 undefined
 */
export function parseOAuthTicket(href: string): OAuthCallbackTicket | undefined {
  try {
    const url = new URL(href)
    const params = new URLSearchParams(url.hash.replace(/^#/, ''))
    for (const [key, value] of url.searchParams) {
      if (!params.has(key)) params.set(key, value)
    }
    const ticket = params.get('ticket')
    if (ticket === null || ticket.trim() === '') return undefined
    const provider = params.get('provider') ?? undefined
    const mode = params.get('mode') ?? undefined
    return {
      ticket,
      ...(provider === null || provider === '' ? {} : { provider }),
      ...(mode === null || mode === '' ? {} : { mode }),
    }
  } catch {
    return undefined
  }
}

/**
 * 兑换成功后清理 URL 中的票据参数，避免刷新页面时重复使用一次性票据。
 *
 * @returns 无返回值；仅在浏览器环境执行 `history.replaceState`
 */
export function clearOAuthTicket(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const dropKeys = ['ticket', 'provider', 'mode', 'redirect']
  const nextHash = new URLSearchParams(url.hash.replace(/^#/, ''))
  for (const key of dropKeys) nextHash.delete(key)
  const nextQuery = new URLSearchParams(url.search)
  for (const key of dropKeys) nextQuery.delete(key)
  const query = nextQuery.toString()
  const hash = nextHash.toString()
  const next = `${url.pathname}${query === '' ? '' : `?${query}`}${hash === '' ? '' : `#${hash}`}`
  window.history.replaceState(null, '', next)
}
