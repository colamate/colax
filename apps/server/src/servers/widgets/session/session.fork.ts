/**
 * @name session.fork.ts
 * @description 分叉会话：复制源会话元数据、事件历史、附件索引与上传文件到新会话。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, eq, isNull } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessions } from '@common/database/schema.js'
import { notFound } from '@common/libs/app-error.js'
import { copySessionContents } from '@widget/session/session.clone.js'
import { getSession } from '@widget/session/session.service.js'

/**
 * 分叉会话：复制源会话元数据、事件历史、附件索引与上传文件到新会话。
 * 新会话保持独立的事件/文件 id，源会话不受影响；工作区目录沿用源会话。
 */
export async function forkSession(ownerId: string, sourceId: string) {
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
  const newId = randomUUID()
  const title = `${source.title} 副本`.slice(0, 255)
  await db.transaction(async (tx) => {
    await tx.insert(holaSessions).values({
      id: newId,
      ownerId,
      title,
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
    await copySessionContents(tx, sourceId, newId)
  })
  return getSession(ownerId, newId)
}
