/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ChatMessage } from '../../../widgets/api/interface/sessions'

export type StreamRole = 'assistant' | 'reasoning'

/**
 * 追加一段增量文本：同一角色紧邻的流式草稿合并，否则新开一条。
 *
 * @param messages 当前消息列表
 * @param role 增量归属角色
 * @param text 本次增量
 * @returns 新列表
 */
export function appendDelta(
  messages: readonly ChatMessage[],
  role: StreamRole,
  text: string,
): ChatMessage[] {
  if (text === '') {
    return [...messages]
  }
  const last = messages[messages.length - 1]
  if (last !== undefined && last.role === role && last.streaming === true) {
    return [...messages.slice(0, -1), { ...last, text: last.text + text }]
  }
  return [
    ...messages,
    {
      id: -Date.now() - Math.random(),
      role,
      text,
      createdAt: new Date().toISOString(),
      streaming: true,
    },
  ]
}

/**
 * 持久消息到达时收口：替换同角色流式草稿，避免增量与最终全文重复。
 *
 * @param messages 当前消息列表
 * @param role 角色
 * @param text 最终全文
 * @returns 新列表
 */
export function settleMessage(
  messages: readonly ChatMessage[],
  role: StreamRole,
  text: string,
): ChatMessage[] {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const item = messages[index]
    if (item?.role === role && item.streaming === true) {
      const next = [...messages]
      next[index] = { ...item, text, streaming: false }
      return next
    }
  }
  return [
    ...messages,
    {
      id: -Date.now() - Math.random(),
      role,
      text,
      createdAt: new Date().toISOString(),
    },
  ]
}

/**
 * 结束本轮：清除所有流式草稿标记，保留已收到的部分文本。
 *
 * @param messages 当前消息列表
 * @returns 新列表
 */
export function finishStreaming(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.map((item) => (item.streaming === true ? { ...item, streaming: false } : item))
}
