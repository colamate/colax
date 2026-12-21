/**
 * @name session.clone.ts
 * @description 复制会话关联的事件、上传文件、附件索引与成员关系。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, eq, lt } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import {
  holaSessionAgents,
  holaSessionAttachments,
  holaSessionEvents,
  holaSessionFiles,
} from '../../common/database/schema.js'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * 复制会话关联的事件、上传文件、附件索引与成员关系。
 * `beforeSeq` 用于编辑分支：只保留目标用户消息之前的上下文，文件与附件仍按会话整体复制。
 *
 * @param tx 外层事务
 * @param sourceId 源会话 id
 * @param targetId 新会话 id
 * @param options.beforeSeq 仅复制 seq 小于该值的事件
 */
export async function copySessionContents(
  tx: Transaction,
  sourceId: string,
  targetId: string,
  options: { beforeSeq?: number } = {},
): Promise<void> {
  const eventConditions = [eq(holaSessionEvents.sessionId, sourceId)]
  if (options.beforeSeq !== undefined) {
    eventConditions.push(lt(holaSessionEvents.seq, options.beforeSeq))
  }
  const events = await tx
    .select()
    .from(holaSessionEvents)
    .where(and(...eventConditions))
    .orderBy(asc(holaSessionEvents.id))
  if (events.length > 0) {
    await tx.insert(holaSessionEvents).values(
      events.map((event) => ({
        sessionId: targetId,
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
          sessionId: targetId,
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
          sessionId: targetId,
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
      .values(members.map((member) => ({ sessionId: targetId, agentId: member.agentId })))
  }
}
