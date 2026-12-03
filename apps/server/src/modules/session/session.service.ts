import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq } from 'drizzle-orm'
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

type CreateInput = z.infer<typeof CreateSessionSchema>
type UpdateInput = z.infer<typeof UpdateSessionSchema>
type AppendInput = z.infer<typeof AppendEventSchema>
type ListInput = z.infer<typeof ListSessionsQuerySchema>
type AttachmentInput = NonNullable<CreateInput['attachments']>[number]

/**
 * Every query in this service is scoped by `ownerId`. The routes obtain it
 * from the verified JWT (`request.auth.sub`), never from client input, so a
 * user can only ever read or mutate their own sessions.
 */
async function ownedSession(ownerId: string, sessionId: string) {
  const [row] = await db
    .select()
    .from(holaSessions)
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
    .limit(1)

  // A session belonging to someone else is indistinguishable from a missing
  // one: never leak existence through a different status code.
  if (!row) {
    throw notFound('Session not found', 'SESSION_NOT_FOUND')
  }
  return row
}

/** Session row plus its member agents and attachment references. */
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
      // createdAt is second-precision, so attachments inserted together tie;
      // order by name as a tiebreak to keep the list stable across reads.
      .orderBy(asc(holaSessionAttachments.createdAt), asc(holaSessionAttachments.name)),
  ])
  return {
    ...session,
    agentIds: members.map((member) => member.agentId),
    attachments,
  }
}

export async function listSessions(ownerId: string, query: ListInput = {}) {
  const conditions = [eq(holaSessions.ownerId, ownerId)]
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
  await db.transaction(async (tx) => {
    await tx.insert(holaSessions).values({
      id,
      ownerId,
      title: input.title,
      providerKind: input.providerKind,
      model: input.model,
      projectId: input.projectId,
      workspaceDir: input.workspaceDir,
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

  // A PATCH that only replaces members or attachments has no scalar column to
  // write; an empty `.set({})` makes drizzle throw and the request becomes a 500.
  const sessionPatch = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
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

export async function deleteSession(ownerId: string, sessionId: string): Promise<void> {
  await ownedSession(ownerId, sessionId)
  await db
    .delete(holaSessions)
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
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
