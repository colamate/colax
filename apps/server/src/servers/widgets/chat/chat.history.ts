/**
 * @name chat.history.ts
 * @description 历史消息分页结果；nextCursor 是最早一条消息的事件 id，用于向前翻页。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, desc, eq, inArray, lt } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessionEvents } from '@common/database/schema.js'
import { readUsage } from '@widget/chat/chat.content.js'
import { commandLabel, commandResultText } from '@widget/chat/chat.notices.js'
import type { ChatMessage, ChatNotice, SessionLike } from '@widget/chat/chat.types.js'

/** 历史消息分页结果；nextCursor 是最早一条消息的事件 id，用于向前翻页。 */
export interface ChatHistoryPage {
  messages: ChatMessage[]
  hasMore: boolean
  nextCursor: number | null
}

const CHAT_EVENT_TYPES = [
  'chat/user',
  'chat/assistant',
  'chat/reasoning',
  'chat/tool-call',
  'chat/tool-result',
  'chat/stop',
  // 失败原因必须随历史返回，否则刷新后只剩一个空白轮次。
  'chat/error',
  'chat/notice',
] as const

/**
 * 读取持久化对话消息，支持按事件 id 向前分页。
 *
 * @param ownerId 会话归属用户（仅用于审计语义，事件按 sessionId 查询）
 * @param session 会话投影
 * @param options.before 只返回 id 小于该事件 id 的更早消息
 * @param options.limit 单页最大消息事件数；默认 50，最大 200
 * @returns 按时间升序排列的一页消息、是否还有更早消息与下一页游标
 */
export async function listChatMessages(
  ownerId: string,
  session: SessionLike,
  options: { before?: number; limit?: number } = {},
): Promise<ChatHistoryPage> {
  void ownerId
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const conditions = [
    eq(holaSessionEvents.sessionId, session.id),
    inArray(holaSessionEvents.type, [...CHAT_EVENT_TYPES]),
  ]
  if (options.before !== undefined) {
    conditions.push(lt(holaSessionEvents.id, options.before))
  }
  // 先按 id 倒序多取一条判断是否还有更早页，再反转为正序整理成消息。
  const rows = await db
    .select()
    .from(holaSessionEvents)
    .where(and(...conditions))
    .orderBy(desc(holaSessionEvents.id))
    .limit(limit + 1)
  const hasMore = rows.length > limit
  const pageRows = (hasMore ? rows.slice(0, limit) : rows).toReversed()
  const messages = buildChatMessages(pageRows)

  return {
    messages,
    hasMore,
    nextCursor: hasMore ? (pageRows[0]?.id ?? null) : null,
  }
}

/** 把历史中旧版斜杠命令标题/结果和原始命令名统一翻译为中文。 */
function normalizeCommandNotice(notice: ChatNotice): ChatNotice {
  if (notice.kind !== 'command') return notice
  const title = typeof notice.title === 'string' ? notice.title : ''
  const detail = typeof notice.detail === 'string' ? commandResultText(notice.detail) : undefined
  return {
    ...notice,
    title: title.startsWith('/') ? commandLabel(title) : title,
    ...(detail === undefined ? {} : { detail }),
  }
}

function buildChatMessages(
  rows: ReadonlyArray<typeof holaSessionEvents.$inferSelect>,
): ChatMessage[] {
  const messages: ChatMessage[] = []
  for (const row of rows) {
    if (row.type === 'chat/tool-result') {
      const callId = typeof row.payload.callId === 'string' ? row.payload.callId : ''
      let target: ChatMessage | undefined
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const item = messages[index]
        if (item?.role === 'tool' && item.tool?.callId === callId) {
          target = item
          break
        }
      }
      if (target !== undefined && target.tool !== undefined) {
        target.tool = {
          ...target.tool,
          output: typeof row.payload.output === 'string' ? row.payload.output : '',
          isError: row.payload.isError === true,
          status: row.payload.isError === true ? 'error' : 'done',
          finishedAt: row.createdAt.toISOString(),
        }
      }
      continue
    }
    if (row.type === 'chat/tool-call') {
      const callId = typeof row.payload.callId === 'string' ? row.payload.callId : ''
      const name = typeof row.payload.name === 'string' ? row.payload.name : '工具'
      messages.push({
        id: row.id,
        role: 'tool',
        text: name,
        createdAt: row.createdAt.toISOString(),
        tool: {
          callId,
          name,
          arguments: typeof row.payload.arguments === 'string' ? row.payload.arguments : '',
          status: 'running',
        },
      })
      continue
    }
    if (row.type === 'chat/stop') {
      messages.push({
        id: row.id,
        role: 'stopped',
        text: '已停止生成',
        createdAt: row.createdAt.toISOString(),
      })
      continue
    }
    if (row.type === 'chat/error') {
      const message = typeof row.payload.message === 'string' ? row.payload.message : ''
      const code = typeof row.payload.code === 'string' ? row.payload.code : undefined
      messages.push({
        id: row.id,
        role: 'error',
        text: message === '' ? '本轮运行失败' : message,
        createdAt: row.createdAt.toISOString(),
        ...(code === undefined ? {} : { code }),
      })
      continue
    }
    if (row.type === 'chat/notice') {
      const notice = normalizeCommandNotice(row.payload as unknown as ChatNotice)
      let merged = false
      if (notice.kind === 'command' && notice.status !== 'running') {
        // 同一条命令的进行中与完成事件合并为一张卡片，只保留一个最终状态。
        for (let index = messages.length - 1; index >= 0; index -= 1) {
          const item = messages[index]
          if (item?.role === 'user' || item?.role === 'assistant') break
          if (
            item?.role === 'notice' &&
            item.notice?.kind === 'command' &&
            item.notice.status === 'running'
          ) {
            const previous = item.notice
            messages[index] = {
              ...item,
              text: previous.title,
              createdAt: row.createdAt.toISOString(),
              notice: { ...previous, ...notice, title: previous.title },
            }
            merged = true
            break
          }
        }
      }
      if (merged) continue
      messages.push({
        id: row.id,
        role: 'notice',
        text: typeof notice.title === 'string' ? notice.title : '',
        createdAt: row.createdAt.toISOString(),
        notice,
      })
      continue
    }
    const model =
      row.type === 'chat/assistant' && typeof row.payload.model === 'string'
        ? row.payload.model
        : ''
    const usage = row.type === 'chat/assistant' ? readUsage(row.payload.usage) : undefined
    const attachments =
      row.type === 'chat/user' && Array.isArray(row.payload.attachments)
        ? (row.payload.attachments as ChatMessage['attachments'])
        : undefined
    messages.push({
      id: row.id,
      role:
        row.type === 'chat/user'
          ? 'user'
          : row.type === 'chat/reasoning'
            ? 'reasoning'
            : 'assistant',
      text: typeof row.payload.text === 'string' ? row.payload.text : '',
      createdAt: row.createdAt.toISOString(),
      ...(model === '' ? {} : { model }),
      ...(usage === undefined ? {} : { usage }),
      ...(attachments === undefined ? {} : { attachments }),
    })
  }
  return messages
}

/**
 * 会话最后一条用户输入，供 regenerate 复用。
 *
 * @param sessionId 会话 id
 * @returns 最近一条 chat/user 文本；没有则 null
 */
export async function lastUserText(sessionId: string): Promise<string | null> {
  const [row] = await db
    .select()
    .from(holaSessionEvents)
    .where(and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.type, 'chat/user')))
    .orderBy(desc(holaSessionEvents.seq))
    .limit(1)
  return typeof row?.payload.text === 'string' ? row.payload.text : null
}
