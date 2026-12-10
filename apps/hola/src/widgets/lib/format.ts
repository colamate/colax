/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/**
 * JSON 紧凑字符串转带缩进的可读文本；解析失败时原样返回。
 * 工具调用参数的展示用，不抛异常。
 *
 * @param value 可能是 JSON 的字符串
 * @returns 可读的 JSON 或原字符串
 */
export function prettyJson(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

/**
 * 会话时间标签：当天只显示时分，跨天追加月日。
 *
 * @param value ISO 时间字符串
 * @returns 本地化的简短时间，如“14:35”或“12/07 14:35”
 */
export function timeLabel(value: string): string {
  const date = new Date(value)
  const today = new Date()
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  return date.toLocaleString('zh-CN', {
    ...(sameDay ? {} : { month: '2-digit', day: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  })
}
