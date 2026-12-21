/**
 * @name running-status.ts
 * @description 运行中轮次的已用秒数：从最后一条用户消息开始计时。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ConversationItem } from '../../../widgets/lib/chat-turns'

/**
 * 运行中轮次的已用秒数：从最后一条用户消息开始计时。
 *
 * 与过程组里的工具进度分开计算，保证尾部只出现一个稳定状态；
 * 外部触发或缺少用户消息的轮次返回 null，由调用方退回通用文案。
 *
 * @param conversation 投影后的对话
 * @param now 当前时间戳（毫秒）
 * @returns 已用秒数；没有用户轮次或时间无效时为 null
 */
export function runningSeconds(
  conversation: readonly ConversationItem[],
  now: number,
): number | null {
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    const entry = conversation[index]
    if (entry?.kind !== 'turn' || entry.turn.user === null) continue
    const started = Date.parse(entry.turn.startedAt)
    if (!Number.isFinite(started)) return null
    return Math.max(0, Math.floor((now - started) / 1000))
  }
  return null
}

/**
 * 运行中轮次的尾部文案：只保留一种措辞，避免思考/工具/回复互相覆盖。
 *
 * @param conversation 投影后的对话
 * @param now 当前时间戳（毫秒）
 * @returns 稳定可读的运行状态
 */
export function runningLabel(conversation: readonly ConversationItem[], now: number): string {
  const seconds = runningSeconds(conversation, now)
  return seconds === null ? '正在处理' : `正在处理 · ${seconds} 秒`
}
