/**
 * @name browser-url.ts
 * @description 规范化用户输入的内嵌浏览器地址：仅允许 http/https，缺省协议补 http://。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type BrowserUrlResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly message: string }

/**
 * 规范化用户输入的内嵌浏览器地址：仅允许 http/https，缺省协议补 http://。
 * 拒绝空值、javascript:/data: 等危险协议与带账号密码的 URL。
 */
export function normalizeBrowserUrl(input: string): BrowserUrlResult {
  const trimmed = input.trim()
  if (trimmed === '') return { ok: false, message: '请输入要访问的地址' }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `http://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { ok: false, message: '地址格式不正确' }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, message: '仅支持 http 或 https 地址' }
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, message: '地址中不能包含账号密码' }
  }
  return { ok: true, url: parsed.toString() }
}
