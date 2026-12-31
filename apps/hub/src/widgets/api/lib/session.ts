/**
 * @name session.ts
 * @description 用户 Cookie 与管理令牌的读取与写入；两者严格隔离，不互相兜底。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AUTH_COOKIE_NAME, MANAGER_TOKEN_STORAGE_KEY } from '@common/config/session'

import type { ManagerSession } from './types'

/** 用户 Cookie 中由 ucenter 写入的登录态。 */
export interface UserSession {
  email: string
  userId: string
  accessToken: string
  refreshToken: string
}

/**
 * 解析 `colax.auth.v1` Cookie 值；兼容 JSON 与 URI 编码两种形式。
 *
 * @param raw 原始 Cookie 值
 * @returns 字段完整时返回用户会话，否则返回 undefined
 */
export function decodeUserSession(raw: string | null | undefined): UserSession | undefined {
  if (raw === null || raw === undefined || raw.trim() === '') return undefined
  try {
    const text = raw.startsWith('%') ? decodeURIComponent(raw) : raw
    const parsed = JSON.parse(text) as Partial<UserSession>
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string'
    ) {
      return parsed as UserSession
    }
  } catch {
    // Cookie 损坏或为空按未登录处理，不使用 localStorage 兜底。
  }
  return undefined
}

/** 从 `document.cookie` 读取用户登录态；Cookie 是唯一事实源。 */
export function readUserSession(): UserSession | undefined {
  if (typeof document === 'undefined') return undefined
  const prefix = `${AUTH_COOKIE_NAME}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) return decodeUserSession(entry.slice(prefix.length))
  }
  return undefined
}

/** 读取管理员 JWT；仅用于 `/hub/admin/*`，绝不读取用户 Cookie。 */
export function readManagerSession(): ManagerSession | undefined {
  if (typeof localStorage === 'undefined') return undefined
  try {
    const raw = localStorage.getItem(MANAGER_TOKEN_STORAGE_KEY)
    if (raw === null || raw === '') return undefined
    const parsed = JSON.parse(raw) as Partial<ManagerSession>
    return typeof parsed.accessToken === 'string' && parsed.accessToken !== ''
      ? (parsed as ManagerSession)
      : undefined
  } catch {
    return undefined
  }
}

/**
 * 持久化管理员 JWT。
 *
 * @param session 管理员登录响应提取的会话
 * @returns 无返回值
 */
export function writeManagerSession(session: ManagerSession): void {
  try {
    localStorage.setItem(MANAGER_TOKEN_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // 隐私模式禁用存储时仅在当前页面会话有效。
  }
}

/** 清除管理员 JWT 与登录态。 */
export function clearManagerSession(): void {
  try {
    localStorage.removeItem(MANAGER_TOKEN_STORAGE_KEY)
  } catch {
    // 清除失败不阻断退出流程。
  }
}
