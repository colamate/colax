/**
 * @name shared.ts
 * @description Owner id comes from the verified JWT, never from client input.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, eq } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { z } from 'zod'

import { db } from '../../common/database/client.js'
import { agents, openbotProjects } from '../../common/database/schema.js'
import { notFound } from '../../common/libs/app-error.js'

/** Owner id comes from the verified JWT, never from client input. */
export function ownerIdOf(request: FastifyRequest): string {
  const ownerId = request.auth?.sub
  if (ownerId === undefined) {
    throw new Error('authenticateUser must populate request.auth')
  }
  return ownerId
}

/** Absolute POSIX path or Windows drive path; relative paths are rejected. */
export const AbsolutePathSchema = z
  .string()
  .trim()
  .min(1)
  .max(700)
  .regex(/^(?:\/|[A-Za-z]:[\\/])/, '必须是绝对路径')

export async function ownedProject(ownerId: string, projectId: string) {
  const [row] = await db
    .select()
    .from(openbotProjects)
    .where(and(eq(openbotProjects.id, projectId), eq(openbotProjects.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Project not found', 'PROJECT_NOT_FOUND')
  }
  return row
}

export async function ownedAgent(ownerId: string, agentId: string) {
  const [row] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, agentId), eq(agents.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Agent not found', 'AGENT_NOT_FOUND')
  }
  return row
}

/** Validate an optional project reference without leaking another user's rows. */
export async function assertProjectRef(
  ownerId: string,
  projectId: string | null | undefined,
): Promise<void> {
  if (projectId !== undefined && projectId !== null) {
    await ownedProject(ownerId, projectId)
  }
}

export async function assertAgentRefs(ownerId: string, agentIds: readonly string[]): Promise<void> {
  for (const agentId of agentIds) {
    await ownedAgent(ownerId, agentId)
  }
}

export const IdParamsSchema = z.object({ id: z.string().uuid() })
