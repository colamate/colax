import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq } from 'drizzle-orm'

import { db } from '../../db/client.js'
import { holaSessionEvents, holaSessions } from '../../db/schema.js'
import { notFound } from '../../lib/app-error.js'
import type {
  AppendEventSchema,
  CreateSessionSchema,
  ListSessionsQuerySchema,
  UpdateSessionSchema,
} from './session.schemas.js'
import type { z } from 'zod'

type CreateInput = z.infer<typeof CreateSessionSchema>
type UpdateInput = z.infer<typeof UpdateSessionSchema>
type AppendInput = z.infer<typeof AppendEventSchema>
type ListInput = z.infer<typeof ListSessionsQuerySchema>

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

export async function listSessions(ownerId: string, query: ListInput = {}) {
  const conditions = [eq(holaSessions.ownerId, ownerId)]
  if (query.status !== undefined) {
    conditions.push(eq(holaSessions.status, query.status))
  }

  return db
    .select()
    .from(holaSessions)
    .where(and(...conditions))
    .orderBy(asc(holaSessions.updatedAt))
}

export async function createSession(ownerId: string, input: CreateInput) {
  const id = randomUUID()
  await db.insert(holaSessions).values({
    id,
    ownerId,
    title: input.title,
    providerKind: input.providerKind,
    model: input.model,
  })

  return ownedSession(ownerId, id)
}

export async function getSession(ownerId: string, sessionId: string) {
  return ownedSession(ownerId, sessionId)
}

export async function updateSession(ownerId: string, sessionId: string, input: UpdateInput) {
  await ownedSession(ownerId, sessionId)

  await db
    .update(holaSessions)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))

  return ownedSession(ownerId, sessionId)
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
