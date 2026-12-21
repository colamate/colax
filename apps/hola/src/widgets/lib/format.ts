/**
 * @name format.ts
 * @description JSON 紧凑字符串转带缩进的可读文本；解析失败时原样返回。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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

/**
 * 耗时标签：不到 1 秒显示毫秒，超过则显示秒并去掉多余的零。
 *
 * @param milliseconds 毫秒；未知时为 null
 * @returns 可读耗时，未知时返回“—”
 */
export function formatDurationMs(milliseconds: number | null): string {
  if (milliseconds === null || !Number.isFinite(milliseconds)) return '—'
  const value = Math.max(0, milliseconds)
  if (value < 1000) return `${String(Math.round(value))} 毫秒`
  const seconds = Number((value / 1000).toFixed(value < 10_000 ? 2 : 1))
  return `${String(seconds)} 秒`
}
