/**
 * @name approval.ts
 * @description 把审批请求的原始输入格式化为可读文本：合法 JSON 缩进展示，其余原样返回。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * 把审批请求的原始输入格式化为可读文本：合法 JSON 缩进展示，其余原样返回。
 *
 * @param input Host 请求携带的原始参数
 * @returns 格式化文本；空输入返回 null
 */
export function formatApprovalInput(input: string | undefined): string | null {
  if (input === undefined) return null
  const trimmed = input.trim()
  if (trimmed === '') return null
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2)
  } catch {
    return trimmed
  }
}

/**
 * 计算审批剩余秒数，最小为 0。
 *
 * @param timeoutAt 超时时间戳（毫秒）
 * @param now 当前时间戳；默认 Date.now()
 */
export function approvalRemainingSeconds(timeoutAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((timeoutAt - now) / 1000))
}
