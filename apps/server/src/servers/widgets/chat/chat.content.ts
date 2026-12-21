/**
 * @name chat.content.ts
 * @description 会话事件中的消息内容块投影。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ChatUsage } from '@widget/chat/chat.types.js'

/** 会话事件中的消息内容块投影。 */
export interface ContentBlock {
  type?: string
  text?: string
  id?: string
  name?: string
  arguments?: string
}

/** 从 `session.event` 事件载荷中取出消息内容块。 */
export function eventBlocks(event: Record<string, unknown>): ContentBlock[] {
  const data = event.data as { message?: { content?: unknown[] } } | undefined
  const blocks = data?.message?.content
  return Array.isArray(blocks)
    ? blocks.filter((block): block is ContentBlock => typeof block === 'object' && block !== null)
    : []
}

/** 合并内容块中的文本片段。 */
export function textOfBlocks(blocks: readonly ContentBlock[]): string {
  return blocks
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text ?? '')
    .join('')
}

/**
 * 读取模型调用的 token 用量；字段缺失或非数字时返回 undefined。
 *
 * @param value 原始 usage 载荷
 */
export function readUsage(value: unknown): ChatUsage | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const raw = value as Record<string, unknown>
  const input = raw.inputTokens
  const output = raw.outputTokens
  const total = raw.totalTokens
  if (
    typeof input !== 'number' ||
    typeof output !== 'number' ||
    typeof total !== 'number' ||
    !Number.isFinite(input) ||
    !Number.isFinite(output) ||
    !Number.isFinite(total)
  ) {
    return undefined
  }
  const cacheRead = raw.cacheReadTokens
  const cacheWrite = raw.cacheWriteTokens
  return {
    inputTokens: input,
    outputTokens: output,
    totalTokens: total,
    ...(typeof cacheRead === 'number' && Number.isFinite(cacheRead)
      ? { cacheReadTokens: cacheRead }
      : {}),
    ...(typeof cacheWrite === 'number' && Number.isFinite(cacheWrite)
      ? { cacheWriteTokens: cacheWrite }
      : {}),
  }
}
