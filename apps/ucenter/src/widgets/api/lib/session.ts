/**
 * @name session.ts
 * @description 登录态 Cookie 与 localStorage 镜像的编解码及读写；Cookie 是事实源。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  AUTH_COOKIE_MAX_AGE_SECONDS,
  AUTH_COOKIE_NAME,
  SESSION_STORAGE_KEY,
  SHARED_AUTH_COOKIE_DOMAIN,
} from '@common/config/session'

/** 与 Hola 共享的登录态结构。 */
export interface AuthSession {
  email: string
  userId: string
  accessToken: string
  refreshToken: string
}

/**
 * 序列化登录态为 Cookie 值（URI 编码）。
 *
 * @param session 完整登录态
 * @returns 可直接写入 `document.cookie` 的字符串
 */
export function encodeAuthSession(session: AuthSession): string {
  return encodeURIComponent(JSON.stringify(session))
}

/**
 * 解析 Cookie 或 localStorage 中的登录态。
 *
 * @param value 原始字符串，可能已 URI 编码
 * @returns 字段完整时返回登录态，损坏或缺失返回 undefined
 */
export function decodeAuthSession(value: string | null | undefined): AuthSession | undefined {
  if (value === null || value === undefined || value === '') return undefined
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Partial<AuthSession>
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string'
    ) {
      return parsed as AuthSession
    }
  } catch {
    // Cookie 损坏按未登录处理。
  }
  return undefined
}

/**
 * 计算共享登录态 Cookie 的 Domain；仅 colamuse.com 子域使用父域，本地回环保持 host-only。
 *
 * @param host `window.location.hostname`
 * @returns 需要设置 Domain 时返回父域，否则 undefined
 */
export function authCookieDomain(host: string): string | undefined {
  const normalized = host.toLowerCase()
  if (normalized === SHARED_AUTH_COOKIE_DOMAIN || normalized.endsWith(`.${SHARED_AUTH_COOKIE_DOMAIN}`)) {
    return SHARED_AUTH_COOKIE_DOMAIN
  }
  return undefined
}

/**
 * 构造写入登录态的 Cookie 字符串。
 *
 * @param session 完整登录态
 * @param host 当前主机名
 * @returns Set-Cookie 风格的赋值串
 */
export function buildAuthCookie(session: AuthSession, host: string): string {
  const domain = authCookieDomain(host)
  const suffix = domain === undefined ? '' : `; Domain=${domain}`
  return `${AUTH_COOKIE_NAME}=${encodeAuthSession(session)}; Path=/; SameSite=Lax; Max-Age=${AUTH_COOKIE_MAX_AGE_SECONDS}${suffix}`
}

/**
 * 构造清除登录态的 Cookie 赋值串；父域与当前主机各清一次以覆盖历史遗留 Cookie。
 *
 * @param host 当前主机名
 * @returns 需要逐条写入 `document.cookie` 的赋值串列表
 */
export function buildClearAuthCookies(host: string): string[] {
  const base = `${AUTH_COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0`
  const domain = authCookieDomain(host)
  return domain === undefined ? [base] : [base, `${base}; Domain=${domain}`]
}

function cookieValue(): string | undefined {
  const prefix = `${AUTH_COOKIE_NAME}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) return entry.slice(prefix.length)
  }
  return undefined
}

/** 读取当前登录态：优先 Cookie，localStorage 仅作为镜像兜底。 */
export function readAuth(): AuthSession | undefined {
  const fromCookie = decodeAuthSession(cookieValue())
  if (fromCookie !== undefined) return fromCookie
  try {
    return decodeAuthSession(localStorage.getItem(SESSION_STORAGE_KEY))
  } catch {
    return undefined
  }
}

/**
 * 持久化登录态到 Cookie 与 localStorage。
 *
 * @param session 完整登录态；调用方负责保证 token 有效
 * @returns 无返回值；localStorage 不可用时静默降级
 */
export function writeAuth(session: AuthSession): void {
  document.cookie = buildAuthCookie(session, window.location.hostname)
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // 加固浏览器可能禁用 localStorage。
  }
}

/** 清除 Cookie 与本地镜像；失败不阻断退出流程。 */
export function clearAuth(): void {
  for (const cookie of buildClearAuthCookies(window.location.hostname)) {
    document.cookie = cookie
  }
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // 清除失败不阻断退出流程。
  }
}

/**
 * 从 `{ user, tokens }` 响应构造登录态。
 *
 * @param payload 登录、验证或 OAuth 票据接口返回体
 * @returns 可直接写入 Cookie 的登录态
 */
export function sessionFromAuthResult(payload: {
  user: { email: string; id: string }
  tokens: { accessToken: string; refreshToken: string }
}): AuthSession {
  return {
    email: payload.user.email,
    userId: payload.user.id,
    accessToken: payload.tokens.accessToken,
    refreshToken: payload.tokens.refreshToken,
  }
}
