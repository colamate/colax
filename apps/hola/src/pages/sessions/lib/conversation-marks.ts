/**
 * @name conversation-marks.ts
 * @description 会话节点：一个用户轮次对应一个点，悬停时展示标题与摘要。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  compactText,
  isContinuableError,
  turnText,
  type AssistantTurn,
  type ConversationItem,
} from '@widget/lib/chat-turns'

/** 会话节点：一个用户轮次对应一个点，悬停时展示标题与摘要。 */
export interface ConversationMark {
  /** 对应 MessageThread 中轮次块的 key，用于滚动定位。 */
  readonly key: string
  /** 用户输入压缩为单行标题。 */
  readonly title: string
  /** 助手正文压缩为摘要；无正文时回退为运行/失败/停止说明。 */
  readonly summary: string
}

/** 超过该轮数才展示节点轨（严格大于 3）。 */
export const CONVERSATION_MARKS_THRESHOLD = 3

/**
 * 为一轮生成摘要：优先取助手正文；失败、停止或仍在生成时给出可读回退。
 *
 * @param turn 助手轮次
 * @returns 单行摘要文本
 */
function summaryOf(turn: AssistantTurn): string {
  const reply = compactText(turnText(turn))
  if (reply !== '') return reply
  const noticeTitle = turn.parts.find((part) => part.kind === 'notice')?.message.notice?.title
  if (noticeTitle !== undefined && noticeTitle !== '') return noticeTitle
  if (turn.error !== null) {
    return isContinuableError(turn.error) ? '已暂停' : compactText(turn.error.text) || '本轮运行失败'
  }
  if (turn.stopped !== null) return compactText(turn.stopped.text) || '已停止生成'
  return turn.completed ? '本轮没有返回正文' : '正在生成回复…'
}

/**
 * 从投影后的对话提取节点轨数据。
 *
 * 只统计带用户消息的轮次；超过 3 轮才返回节点，否则返回空数组隐藏轨道。
 *
 * @param conversation 投影后的对话
 * @returns 按时间顺序排列的节点；未超过 3 轮时为空
 */
export function buildConversationMarks(
  conversation: readonly ConversationItem[],
): readonly ConversationMark[] {
  const marks: ConversationMark[] = []
  for (const entry of conversation) {
    if (entry.kind !== 'turn' || entry.turn.user === null) continue
    marks.push({
      key: entry.turn.key,
      title: compactText(entry.turn.user.text) || '未命名消息',
      summary: summaryOf(entry.turn),
    })
  }
  return marks.length > CONVERSATION_MARKS_THRESHOLD ? marks : []
}
