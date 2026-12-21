/**
 * @name session-link.ts
 * @description 从查询串读取会话 id；空白值按未指定处理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export const SESSION_ID_PARAM = 'session_id'

/** 从查询串读取会话 id；空白值按未指定处理。 */
export function readSessionIdFromSearch(search: string): string | null {
  const value = new URLSearchParams(search).get(SESSION_ID_PARAM)?.trim()
  return value === undefined || value === '' ? null : value
}

/**
 * 生成带 `?session_id=` 的完整链接。
 * 传入 `null` 时移除该参数，同时保留其他查询参数与 hash。
 */
export function sessionUrl(href: string, sessionId: string | null): string {
  const url = new URL(href)
  if (sessionId === null) {
    url.searchParams.delete(SESSION_ID_PARAM)
  } else {
    url.searchParams.set(SESSION_ID_PARAM, sessionId)
  }
  return url.toString()
}
