/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '../../db/client.js'
import {
  holaSessionAgents,
  holaSessionAttachments,
  holaSessionEvents,
  holaSessions,
} from '../../db/schema.js'
import { notFound } from '../../lib/app-error.js'
import { assertAgentRefs, assertProjectRef } from '../openbot/shared.js'
import type {
  AppendEventSchema,
  CreateSessionSchema,
  ListSessionsQuerySchema,
  UpdateSessionSchema,
} from './session.schemas.js'
import { ensureSessionWorkspace, removeSessionWorkspace } from './session.workspace.js'

type CreateInput = z.infer<typeof CreateSessionSchema>
type UpdateInput = z.infer<typeof UpdateSessionSchema>
type AppendInput = z.infer<typeof AppendEventSchema>
type ListInput = z.infer<typeof ListSessionsQuerySchema>
type AttachmentInput = NonNullable<CreateInput['attachments']>[number]

/**
 * 本服务的所有查询都必须带 `ownerId`。
 * 路由从已验证 JWT 的 `sub` 取值，绝不接受客户端传入，确保用户只能读写自己的会话。
 */
async function ownedSession(ownerId: string, sessionId: string) {
  const [row] = await db
    .select()
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.id, sessionId),
        eq(holaSessions.ownerId, ownerId),
        isNull(holaSessions.deletedAt),
      ),
    )
    .limit(1)

  // 他人的会话必须与不存在完全一致，不能通过状态码泄露资源是否存在。
  if (!row) {
    throw notFound('Session not found', 'SESSION_NOT_FOUND')
  }
  return row
}

/** 会话行，附带成员 Agent 与附件索引。 */
export async function getSession(ownerId: string, sessionId: string) {
  const session = await ownedSession(ownerId, sessionId)
  const [members, attachments] = await Promise.all([
    db
      .select({ agentId: holaSessionAgents.agentId })
      .from(holaSessionAgents)
      .where(eq(holaSessionAgents.sessionId, sessionId)),
    db
      .select()
      .from(holaSessionAttachments)
      .where(eq(holaSessionAttachments.sessionId, sessionId))
      // createdAt 只有秒级精度，同批插入会并列；用名称兜底，保证多次读取顺序稳定。
      .orderBy(asc(holaSessionAttachments.createdAt), asc(holaSessionAttachments.name)),
  ])
  return {
    ...session,
    agentIds: members.map((member) => member.agentId),
    attachments,
  }
}

export async function listSessions(ownerId: string, query: ListInput = {}) {
  const conditions = [eq(holaSessions.ownerId, ownerId), isNull(holaSessions.deletedAt)]
  if (query.status !== undefined) {
    conditions.push(eq(holaSessions.status, query.status))
  }
  if (query.projectId !== undefined) {
    conditions.push(eq(holaSessions.projectId, query.projectId))
  }

  return db
    .select()
    .from(holaSessions)
    .where(and(...conditions))
    .orderBy(desc(holaSessions.updatedAt))
}

async function insertMembers(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  sessionId: string,
  agentIds: readonly string[],
): Promise<void> {
  if (agentIds.length === 0) {
    return
  }
  await tx.insert(holaSessionAgents).values(agentIds.map((agentId) => ({ sessionId, agentId })))
}

async function insertAttachments(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  sessionId: string,
  attachments: readonly AttachmentInput[],
): Promise<void> {
  if (attachments.length === 0) {
    return
  }
  await tx.insert(holaSessionAttachments).values(
    attachments.map((attachment) => ({
      id: randomUUID(),
      sessionId,
      name: attachment.name,
      path: attachment.path,
      kind: attachment.kind ?? 'file',
      size: attachment.size,
    })),
  )
}

export async function createSession(ownerId: string, input: CreateInput) {
  await assertProjectRef(ownerId, input.projectId)
  if (input.agentIds !== undefined) {
    await assertAgentRefs(ownerId, input.agentIds)
  }

  const id = randomUUID()
  // 未指定目录的会话获得独立托管目录；删除时也只清理这一层，不动用户项目。
  const workspaceDir =
    input.workspaceDir ??
    (await ensureSessionWorkspace(ownerId, id).catch(() => {
      // 只读部署无法创建托管目录时仍允许建会话，运行时回退到仓库根目录。
      return null
    }))
  await db.transaction(async (tx) => {
    await tx.insert(holaSessions).values({
      id,
      ownerId,
      title: input.title,
      providerKind: input.providerKind,
      model: input.model,
      projectId: input.projectId,
      workspaceDir,
    })
    await insertMembers(tx, id, input.agentIds ?? [])
    await insertAttachments(tx, id, input.attachments ?? [])
  })

  return getSession(ownerId, id)
}

export async function updateSession(ownerId: string, sessionId: string, input: UpdateInput) {
  await ownedSession(ownerId, sessionId)
  await assertProjectRef(ownerId, input.projectId)
  if (input.agentIds !== undefined) {
    await assertAgentRefs(ownerId, input.agentIds)
  }

  // 只替换成员/附件的 PATCH 没有标量列可写；空 `.set({})` 会让 drizzle 抛错并变成 500。
  const sessionPatch = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.providerKind !== undefined ? { providerKind: input.providerKind } : {}),
    ...(input.model !== undefined ? { model: input.model } : {}),
    ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
    ...(input.workspaceDir !== undefined ? { workspaceDir: input.workspaceDir } : {}),
  }

  await db.transaction(async (tx) => {
    if (Object.keys(sessionPatch).length > 0) {
      await tx
        .update(holaSessions)
        .set(sessionPatch)
        .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
    }

    if (input.agentIds !== undefined) {
      await tx.delete(holaSessionAgents).where(eq(holaSessionAgents.sessionId, sessionId))
      await insertMembers(tx, sessionId, input.agentIds)
    }
    if (input.attachments !== undefined) {
      await tx.delete(holaSessionAttachments).where(eq(holaSessionAttachments.sessionId, sessionId))
      await insertAttachments(tx, sessionId, input.attachments)
    }
  })

  return getSession(ownerId, sessionId)
}

/**
 * 软删除一个或多个会话，并清理对应的托管工作区。
 * 他人的 id 会被静默忽略，批量删除不能借结果泄露资源是否存在。
 *
 * @param sessionIds 待删除会话 ID，可包含重复项
 * @returns 实际删除的会话 ID，供路由停止对应的聊天运行时
 */

export async function deleteSessions(
  ownerId: string,
  sessionIds: readonly string[],
): Promise<string[]> {
  const uniqueIds = [...new Set(sessionIds)]
  if (uniqueIds.length === 0) {
    return []
  }

  const rows = await db
    .select({ id: holaSessions.id, workspaceDir: holaSessions.workspaceDir })
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        inArray(holaSessions.id, uniqueIds),
        isNull(holaSessions.deletedAt),
      ),
    )
  if (rows.length === 0) {
    return []
  }

  const ids = rows.map((row) => row.id)
  await db
    .update(holaSessions)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        inArray(holaSessions.id, ids),
        isNull(holaSessions.deletedAt),
      ),
    )

  await Promise.allSettled(
    rows.map((row) => removeSessionWorkspace(ownerId, row.id, row.workspaceDir)),
  )
  return ids
}

export async function deleteSession(ownerId: string, sessionId: string): Promise<string[]> {
  await ownedSession(ownerId, sessionId)
  return deleteSessions(ownerId, [sessionId])
}

export async function listEvents(ownerId: string, sessionId: string) {
  await ownedSession(ownerId, sessionId)

  return db
    .select()
    .from(holaSessionEvents)
    .where(eq(holaSessionEvents.sessionId, sessionId))
    .orderBy(asc(holaSessionEvents.seq))
}

export async function appendEvent(ownerId: string, sessionId: string, input: AppendInput) {
  return db.transaction(async (tx) => {
    await ownedSession(ownerId, sessionId)

    const [latest] = await tx
      .select({ seq: holaSessionEvents.seq })
      .from(holaSessionEvents)
      .where(eq(holaSessionEvents.sessionId, sessionId))
      .orderBy(desc(holaSessionEvents.seq))
      .limit(1)

    const seq = latest === undefined ? 0 : latest.seq + 1
    await tx.insert(holaSessionEvents).values({
      sessionId,
      seq,
      type: input.type,
      payload: input.payload,
    })

    const [row] = await tx
      .select()
      .from(holaSessionEvents)
      .where(and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.seq, seq)))
      .limit(1)

    return row
  })
}
