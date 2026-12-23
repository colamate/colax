/**
 * @name hola-sessions.service.ts
 * @description 管理端 Hola 会话日志：跨用户检索、会话详情与对话预览。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, asc, count, desc, eq, inArray, isNull, like, or, type SQL } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import {
  holaSessionAttachments,
  holaSessionEvents,
  holaSessionFiles,
  holaSessions,
  operators,
  users,
} from '@common/database/schema.js'
import { notFound } from '@common/libs/app-error.js'
import { offsetOf, type Paginated } from '@widget/manager/shared.js'

export type SessionSearchField = 'all' | 'title' | 'user' | 'sessionId' | 'model'

export interface AdminSessionListQuery {
  query?: string
  searchField?: SessionSearchField
  status?: 'active' | 'archived'
  userId?: string
  operatorId?: string
  page: number
  pageSize: number
}

export interface AdminSessionItem {
  id: string
  title: string
  status: 'active' | 'archived'
  ownerId: string
  ownerEmail: string
  ownerName: string
  ownerStatus: 'active' | 'disabled'
  operatorId: string | null
  operatorName: string | null
  providerKind: string | null
  model: string | null
  workspaceDir: string | null
  messageCount: number
  createdAt: string
  updatedAt: string
}

export interface AdminSessionDetail extends AdminSessionItem {
  eventCount: number
  attachmentCount: number
  fileCount: number
  lastMessageAt: string | null
}

export interface SessionPreviewMessage {
  id: number
  seq: number
  role: 'user' | 'assistant'
  text: string
  model: string | null
  createdAt: string
}

function sessionConditions(query: AdminSessionListQuery) {
  const conditions: SQL[] = [isNull(holaSessions.deletedAt)]
  if (query.status !== undefined) conditions.push(eq(holaSessions.status, query.status))
  if (query.userId !== undefined) conditions.push(eq(holaSessions.ownerId, query.userId))
  if (query.operatorId !== undefined) conditions.push(eq(users.operatorId, query.operatorId))
  const keyword = query.query?.trim() ?? ''
  if (keyword !== '') {
    const pattern = `%${keyword}%`
    const field = query.searchField ?? 'all'
    if (field === 'title') conditions.push(like(holaSessions.title, pattern))
    else if (field === 'user') {
      conditions.push(or(like(users.email, pattern), like(users.displayName, pattern)) as SQL)
    } else if (field === 'sessionId') conditions.push(like(holaSessions.id, pattern))
    else if (field === 'model') conditions.push(like(holaSessions.model, pattern))
    else {
      conditions.push(
        or(
          like(holaSessions.title, pattern),
          like(users.email, pattern),
          like(users.displayName, pattern),
          like(holaSessions.id, pattern),
          like(holaSessions.model, pattern),
        ) as SQL,
      )
    }
  }
  return and(...conditions)
}

function baseSessionSelect() {
  return db
    .select({
      id: holaSessions.id,
      title: holaSessions.title,
      status: holaSessions.status,
      ownerId: holaSessions.ownerId,
      ownerEmail: users.email,
      ownerName: users.displayName,
      ownerStatus: users.status,
      operatorId: users.operatorId,
      operatorName: operators.name,
      providerKind: holaSessions.providerKind,
      model: holaSessions.model,
      workspaceDir: holaSessions.workspaceDir,
      createdAt: holaSessions.createdAt,
      updatedAt: holaSessions.updatedAt,
    })
    .from(holaSessions)
    .innerJoin(users, eq(holaSessions.ownerId, users.id))
    .leftJoin(operators, eq(users.operatorId, operators.id))
}

type SessionBaseRow = Awaited<ReturnType<ReturnType<typeof baseSessionSelect>['execute']>>[number]

async function messageCounts(ids: readonly string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map()
  const rows = await db
    .select({ sessionId: holaSessionEvents.sessionId, value: count() })
    .from(holaSessionEvents)
    .where(
      and(
        inArray(holaSessionEvents.sessionId, [...ids]),
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant']),
      ),
    )
    .groupBy(holaSessionEvents.sessionId)
  const map = new Map<string, number>()
  for (const row of rows) map.set(row.sessionId, Number(row.value))
  return map
}

function toItem(row: SessionBaseRow, messageCount: number): AdminSessionItem {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    ownerId: row.ownerId,
    ownerEmail: row.ownerEmail,
    ownerName: row.ownerName,
    ownerStatus: row.ownerStatus,
    operatorId: row.operatorId,
    operatorName: row.operatorName,
    providerKind: row.providerKind,
    model: row.model,
    workspaceDir: row.workspaceDir,
    messageCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * 分页检索跨用户 Hola 会话日志。
 *
 * @param query 搜索类目、关键词、状态、用户/运营商与分页条件
 * @returns 会话分页结果
 */
export async function listAdminSessions(
  query: AdminSessionListQuery,
): Promise<Paginated<AdminSessionItem>> {
  const where = sessionConditions(query)
  const rows = await baseSessionSelect()
    .where(where)
    .orderBy(desc(holaSessions.updatedAt))
    .limit(query.pageSize)
    .offset(offsetOf(query))
  const counted = await db
    .select({ value: count() })
    .from(holaSessions)
    .innerJoin(users, eq(holaSessions.ownerId, users.id))
    .where(where)
  const counts = await messageCounts(rows.map((row) => row.id))
  return {
    items: rows.map((row) => toItem(row, counts.get(row.id) ?? 0)),
    total: Number(counted[0]?.value ?? 0),
    page: query.page,
    pageSize: query.pageSize,
  }
}

/**
 * 读取会话详情（含事件/附件/文件计数）。
 *
 * @param id 会话 ID
 * @returns 会话详情
 * @throws 会话不存在时抛出 404 SESSION_NOT_FOUND
 */
export async function getAdminSession(id: string): Promise<{ session: AdminSessionDetail }> {
  const [row] = await baseSessionSelect().where(eq(holaSessions.id, id)).limit(1)
  if (row === undefined) {
    throw notFound('会话不存在', 'SESSION_NOT_FOUND')
  }
  const [counts] = await db
    .select({ value: count() })
    .from(holaSessionEvents)
    .where(eq(holaSessionEvents.sessionId, id))
  const [messages] = await db
    .select({ value: count() })
    .from(holaSessionEvents)
    .where(
      and(
        eq(holaSessionEvents.sessionId, id),
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant']),
      ),
    )
  const [attachments] = await db
    .select({ value: count() })
    .from(holaSessionAttachments)
    .where(eq(holaSessionAttachments.sessionId, id))
  const [files] = await db
    .select({ value: count() })
    .from(holaSessionFiles)
    .where(eq(holaSessionFiles.sessionId, id))
  const [lastMessage] = await db
    .select({ createdAt: holaSessionEvents.createdAt })
    .from(holaSessionEvents)
    .where(
      and(
        eq(holaSessionEvents.sessionId, id),
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant']),
      ),
    )
    .orderBy(desc(holaSessionEvents.createdAt))
    .limit(1)
  return {
    session: {
      ...toItem(row, Number(messages?.value ?? 0)),
      eventCount: Number(counts?.value ?? 0),
      attachmentCount: Number(attachments?.value ?? 0),
      fileCount: Number(files?.value ?? 0),
      lastMessageAt: lastMessage?.createdAt.toISOString() ?? null,
    },
  }
}

/**
 * 预览会话对话消息；只返回最近的 200 条用户/助手文本，避免响应过大。
 *
 * @param id 会话 ID
 * @returns 按事件顺序排列的预览消息
 * @throws 会话不存在时抛出 404 SESSION_NOT_FOUND
 */
export async function previewAdminSession(
  id: string,
): Promise<{ sessionId: string; title: string; messages: SessionPreviewMessage[] }> {
  const [session] = await db
    .select({ id: holaSessions.id, title: holaSessions.title })
    .from(holaSessions)
    .where(and(eq(holaSessions.id, id), isNull(holaSessions.deletedAt)))
    .limit(1)
  if (session === undefined) {
    throw notFound('会话不存在', 'SESSION_NOT_FOUND')
  }
  const rows = await db
    .select({
      id: holaSessionEvents.id,
      seq: holaSessionEvents.seq,
      type: holaSessionEvents.type,
      payload: holaSessionEvents.payload,
      createdAt: holaSessionEvents.createdAt,
    })
    .from(holaSessionEvents)
    .where(
      and(
        eq(holaSessionEvents.sessionId, id),
        inArray(holaSessionEvents.type, ['chat/user', 'chat/assistant']),
      ),
    )
    .orderBy(asc(holaSessionEvents.seq))
    .limit(200)
  return {
    sessionId: session.id,
    title: session.title,
    messages: rows
      .map((row) => {
        const text = typeof row.payload.text === 'string' ? row.payload.text : ''
        if (text.trim() === '') return null
        const role = row.type === 'chat/user' ? 'user' : 'assistant'
        const model = typeof row.payload.model === 'string' ? row.payload.model : null
        return {
          id: row.id,
          seq: row.seq,
          role,
          text,
          model,
          createdAt: row.createdAt.toISOString(),
        } satisfies SessionPreviewMessage
      })
      .filter((item): item is SessionPreviewMessage => item !== null),
  }
}
