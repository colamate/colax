/**
 * @name auth-session.ts
 * @description 外壳监听该事件，把界面切回登录页并保留返回目标。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AUTH_COOKIE_MAX_AGE_SECONDS, SESSION_KEY } from '@common/config/session'
import { platform } from '@widget/platform'
import type { AuthState } from '@widget/api/interface/auth'

const COOKIE_NAME = 'colax.auth.v1'

/** 外壳监听该事件，把界面切回登录页并保留返回目标。 */
export const AUTH_EXPIRED_EVENT = 'colax:auth-expired'

/**
 * 解析持久化的登录态。
 *
 * @param value Cookie 或 localStorage 中的原始字符串（可能已 URI 编码）
 * @returns 字段完整时返回登录态，损坏或缺失返回 undefined
 */
export function decode(value: string | undefined): AuthState | undefined {
  if (value === undefined || value === '') return undefined
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Partial<AuthState>
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string'
    ) {
      return parsed as AuthState
    }
  } catch {
    // Cookie 内容损坏时按未登录处理。
  }
  return undefined
}

function cookieValue(): string | undefined {
  const prefix = `${COOKIE_NAME}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) return entry.slice(prefix.length)
  }
  return undefined
}

/**
 * 读取当前登录态。Cookie 是事实源（nginx 依赖它路由），localStorage 只是镜像。
 *
 * @returns 已登录返回登录态，否则 undefined
 */
export function readAuth(): AuthState | undefined {
  const fromCookie = decode(cookieValue())
  if (fromCookie !== undefined) return fromCookie
  try {
    return decode(localStorage.getItem(SESSION_KEY) ?? undefined)
  } catch {
    return undefined
  }
}

/**
 * 写入登录态到 Cookie 与 localStorage。
 *
 * @param next 完整登录态；调用方负责保证 token 有效
 * @returns 无返回值；localStorage 不可用时静默降级
 */
export function writeAuth(next: AuthState): void {
  const domain = platform.authCookieDomain()
  const suffix = domain === undefined ? '' : `; Domain=${domain}`
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(next))}; Path=/; SameSite=Lax; Max-Age=${AUTH_COOKIE_MAX_AGE_SECONDS}${suffix}`
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(next))
  } catch {
    // 加固浏览器可能禁用 localStorage。
  }
}

/** 广播登录过期事件，让外壳统一回到登录页。 */
export function notifyAuthExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
  }
}

/**
 * 清除本地登录态（Cookie + localStorage 镜像）。
 *
 * @returns 无返回值；清除失败不阻断退出流程
 */
export function clearAuth(): void {
  document.cookie = `${COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0`
  const domain = platform.authCookieDomain()
  if (domain !== undefined) {
    document.cookie = `${COOKIE_NAME}=; Path=/; Domain=${domain}; SameSite=Lax; Max-Age=0`
  }
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // 清除失败不阻断退出流程。
  }
}
