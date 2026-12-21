/**
 * @name session.branch.ts
 * @description 生成编辑分支标题：保留源标题语义并追加「分支」，超长时截断源标题。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, eq, isNull } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessionEvents, holaSessions } from '@common/database/schema.js'
import { badRequest, notFound } from '@common/libs/app-error.js'
import { copySessionContents } from '@widget/session/session.clone.js'
import { getSession } from '@widget/session/session.service.js'

const BRANCH_SUFFIX = ' 分支'
const TITLE_MAX_LENGTH = 255

/**
 * 生成编辑分支标题：保留源标题语义并追加「分支」，超长时截断源标题。
 *
 * @param sourceTitle 源会话标题
 * @returns 不超过 255 字的新标题
 */
export function branchSessionTitle(sourceTitle: string): string {
  const clean = sourceTitle.trim() === '' ? '新对话' : sourceTitle.trim()
  const room = TITLE_MAX_LENGTH - BRANCH_SUFFIX.length
  return `${clean.slice(0, room)}${BRANCH_SUFFIX}`
}

/**
 * 从指定用户消息之前创建分支会话：复制源会话元数据与截断前的历史，
 * 源会话保持不变；调用方随后在新会话中发送编辑后的用户消息。
 *
 * @param ownerId 会话归属用户
 * @param sourceId 源会话 id
 * @param beforeEventId 目标用户消息的事件 id（不包含在新分支历史中）
 * @returns 新建分支会话明细
 */
export async function branchSession(ownerId: string, sourceId: string, beforeEventId: number) {
  const [source] = await db
    .select()
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.id, sourceId),
        eq(holaSessions.ownerId, ownerId),
        isNull(holaSessions.deletedAt),
      ),
    )
    .limit(1)
  if (source === undefined) {
    throw notFound('Session not found', 'SESSION_NOT_FOUND')
  }
  const [target] = await db
    .select()
    .from(holaSessionEvents)
    .where(and(eq(holaSessionEvents.id, beforeEventId), eq(holaSessionEvents.sessionId, sourceId)))
    .limit(1)
  if (target === undefined) {
    throw notFound('Session event not found', 'SESSION_EVENT_NOT_FOUND')
  }
  if (target.type !== 'chat/user') {
    throw badRequest('只能从用户消息创建分支', 'SESSION_EVENT_NOT_USER')
  }

  const newId = randomUUID()
  await db.transaction(async (tx) => {
    await tx.insert(holaSessions).values({
      id: newId,
      ownerId,
      title: branchSessionTitle(source.title),
      providerKind: source.providerKind,
      model: source.model,
      reasoningEffort: source.reasoningEffort,
      contextWindow: source.contextWindow,
      maxOutput: source.maxOutput,
      projectId: source.projectId,
      workspaceDir: source.workspaceDir,
      permissionPreset: source.permissionPreset,
      goalText: source.goalText,
      goalStatus: source.goalStatus,
      planMode: false,
      planDocument: null,
      planStatus: null,
    })
    await copySessionContents(tx, sourceId, newId, { beforeSeq: target.seq })
  })
  return getSession(ownerId, newId)
}
