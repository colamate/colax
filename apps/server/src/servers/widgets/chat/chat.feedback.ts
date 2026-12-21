/**
 * @name chat.feedback.ts
 * @description 读取会话全部反馈记录（只写日志事件，不进入对话历史或模型上下文）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, asc, eq } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import { holaSessionEvents } from '../../common/database/schema.js'
import { appendEvent } from '../session/session.service.js'

export type FeedbackRating = 'like' | 'dislike'

export interface FeedbackItem {
  readonly id: number
  readonly messageId: number | null
  readonly rating: FeedbackRating
  readonly category: string | null
  readonly note: string | null
  readonly createdAt: string
}

export interface FeedbackInput {
  readonly messageId?: number
  readonly rating: FeedbackRating
  readonly category?: string
  readonly note?: string
}

function itemOf(row: typeof holaSessionEvents.$inferSelect): FeedbackItem {
  const payload = row.payload
  return {
    id: row.id,
    messageId: typeof payload.messageId === 'number' ? payload.messageId : null,
    rating: payload.rating === 'dislike' ? 'dislike' : 'like',
    category: typeof payload.category === 'string' ? payload.category : null,
    note: typeof payload.note === 'string' ? payload.note : null,
    createdAt: row.createdAt.toISOString(),
  }
}

/** 读取会话全部反馈记录（只写日志事件，不进入对话历史或模型上下文）。 */
export async function listFeedback(sessionId: string): Promise<FeedbackItem[]> {
  const rows = await db
    .select()
    .from(holaSessionEvents)
    .where(
      and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.type, 'chat/feedback')),
    )
    .orderBy(asc(holaSessionEvents.id))
  return rows.map(itemOf)
}

/** 记录一条消息反馈；写入 `chat/feedback` 事件。 */
export async function createFeedback(
  ownerId: string,
  sessionId: string,
  input: FeedbackInput,
): Promise<FeedbackItem> {
  const row = await appendEvent(ownerId, sessionId, {
    type: 'chat/feedback',
    payload: {
      ...(input.messageId === undefined ? {} : { messageId: input.messageId }),
      rating: input.rating,
      ...(input.category === undefined ? {} : { category: input.category }),
      ...(input.note === undefined ? {} : { note: input.note }),
    },
  })
  if (row === undefined) {
    throw new Error('反馈写入失败')
  }
  return itemOf(row)
}
