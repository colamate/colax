/**
 * @name agent.service.ts
 * @description Server servers/widgets/openbot/assets/agent.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, ne } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { agents } from '@common/database/schema.js'
import { conflict } from '@common/libs/app-error.js'
import { ownedAgent } from '@widget/openbot/shared.js'
import type { CreateAgentSchema, UpdateAgentSchema } from '@widget/openbot/assets/assets.schemas.js'

type CreateInput = z.infer<typeof CreateAgentSchema>
type UpdateInput = z.infer<typeof UpdateAgentSchema>

async function assertNameFree(ownerId: string, name: string, exceptId?: string): Promise<void> {
  const conditions = [eq(agents.ownerId, ownerId), eq(agents.name, name)]
  if (exceptId !== undefined) {
    conditions.push(ne(agents.id, exceptId))
  }
  const [row] = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(...conditions))
    .limit(1)
  if (row !== undefined) {
    throw conflict('同名 Agent 已存在', 'AGENT_NAME_TAKEN')
  }
}

export async function listAgents(ownerId: string) {
  return db.select().from(agents).where(eq(agents.ownerId, ownerId)).orderBy(desc(agents.updatedAt))
}

export async function createAgent(ownerId: string, input: CreateInput) {
  await assertNameFree(ownerId, input.name)
  const id = randomUUID()
  await db.insert(agents).values({
    id,
    ownerId,
    name: input.name,
    description: input.description,
    config: input.config,
    enabled: input.enabled ?? true,
  })
  return ownedAgent(ownerId, id)
}

export async function updateAgent(ownerId: string, id: string, input: UpdateInput) {
  await ownedAgent(ownerId, id)
  if (input.name !== undefined) {
    await assertNameFree(ownerId, input.name, id)
  }
  await db
    .update(agents)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.config !== undefined ? { config: input.config } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    })
    .where(and(eq(agents.id, id), eq(agents.ownerId, ownerId)))
  return ownedAgent(ownerId, id)
}

export async function deleteAgent(ownerId: string, id: string): Promise<void> {
  await ownedAgent(ownerId, id)
  await db.delete(agents).where(and(eq(agents.id, id), eq(agents.ownerId, ownerId)))
}
