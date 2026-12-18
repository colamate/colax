/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { randomUUID } from 'node:crypto'

import { and, asc, eq, isNull } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import {
  holaSessionAgents,
  holaSessionAttachments,
  holaSessionEvents,
  holaSessionFiles,
  holaSessions,
} from '../../common/database/schema.js'
import { notFound } from '../../common/libs/app-error.js'
import { getSession } from './session.service.js'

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

    const events = await tx
      .select()
      .from(holaSessionEvents)
      .where(eq(holaSessionEvents.sessionId, sourceId))
      .orderBy(asc(holaSessionEvents.id))
    if (events.length > 0) {
      await tx.insert(holaSessionEvents).values(
        events.map((event) => ({
          sessionId: newId,
          seq: event.seq,
          type: event.type,
          payload: event.payload,
          createdAt: event.createdAt,
        })),
      )
    }

    const files = await tx
      .select()
      .from(holaSessionFiles)
      .where(eq(holaSessionFiles.sessionId, sourceId))
    const fileIdMap = new Map<string, string>()
    if (files.length > 0) {
      await tx.insert(holaSessionFiles).values(
        files.map((file) => {
          const id = randomUUID()
          fileIdMap.set(file.id, id)
          return {
            id,
            sessionId: newId,
            name: file.name,
            mimeType: file.mimeType,
            size: file.size,
            content: file.content,
          }
        }),
      )
    }

    const attachments = await tx
      .select()
      .from(holaSessionAttachments)
      .where(eq(holaSessionAttachments.sessionId, sourceId))
    if (attachments.length > 0) {
      await tx.insert(holaSessionAttachments).values(
        attachments.map((attachment) => {
          const fileId = attachment.path.startsWith('file:')
            ? attachment.path.slice('file:'.length)
            : null
          const mapped =
            fileId !== null && fileIdMap.has(fileId)
              ? `file:${fileIdMap.get(fileId) ?? fileId}`
              : attachment.path
          return {
            id: randomUUID(),
            sessionId: newId,
            name: attachment.name,
            path: mapped,
            kind: attachment.kind,
            size: attachment.size,
          }
        }),
      )
    }

    const members = await tx
      .select({ agentId: holaSessionAgents.agentId })
      .from(holaSessionAgents)
      .where(eq(holaSessionAgents.sessionId, sourceId))
    if (members.length > 0) {
      await tx
        .insert(holaSessionAgents)
        .values(members.map((member) => ({ sessionId: newId, agentId: member.agentId })))
    }
  })
  return getSession(ownerId, newId)
}
