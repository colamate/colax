/**
 * @name message-edit.ts
 * @description 判断一条消息是否允许编辑重发：只支持已落库的真实用户消息，
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ChatMessage } from '../../../widgets/api/interface/sessions'

/**
 * 判断一条消息是否允许编辑重发：只支持已落库的真实用户消息，
 * 排队中的本地乐观消息没有服务端事件 id，不能作为分支锚点。
 *
 * @param message 会话消息
 * @returns 是否可编辑
 */
export function canEditMessage(message: ChatMessage): boolean {
  return (
    message.role === 'user' &&
    message.id > 0 &&
    message.pending !== true &&
    message.streaming !== true
  )
}

/**
 * 归一化编辑后的发送文本：去掉首尾空白，空内容不允许提交。
 *
 * @param text 编辑框原文
 * @returns 可发送文本；空白时为 null
 */
export function normalizeEditText(text: string): string | null {
  const trimmed = text.trim()
  return trimmed === '' ? null : trimmed
}
