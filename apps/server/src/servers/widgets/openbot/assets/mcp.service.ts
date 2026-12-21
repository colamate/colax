/**
 * @name mcp.service.ts
 * @description Server servers/widgets/openbot/assets/mcp.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, ne } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { mcpServers } from '@common/database/schema.js'
import { conflict, notFound } from '@common/libs/app-error.js'
import type {
  CreateMcpServerSchema,
  UpdateMcpServerSchema,
} from '@widget/openbot/assets/assets.schemas.js'

type CreateInput = z.infer<typeof CreateMcpServerSchema>
type UpdateInput = z.infer<typeof UpdateMcpServerSchema>

async function ownedServer(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(mcpServers)
    .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('MCP server not found', 'MCP_NOT_FOUND')
  }
  return row
}

async function assertNameFree(ownerId: string, name: string, exceptId?: string): Promise<void> {
  const conditions = [eq(mcpServers.ownerId, ownerId), eq(mcpServers.name, name)]
  if (exceptId !== undefined) {
    conditions.push(ne(mcpServers.id, exceptId))
  }
  const [row] = await db
    .select({ id: mcpServers.id })
    .from(mcpServers)
    .where(and(...conditions))
    .limit(1)
  if (row !== undefined) {
    throw conflict('同名 MCP 已存在', 'MCP_NAME_TAKEN')
  }
}

export async function listMcpServers(ownerId: string) {
  return db
    .select()
    .from(mcpServers)
    .where(eq(mcpServers.ownerId, ownerId))
    .orderBy(desc(mcpServers.updatedAt))
}

export async function createMcpServer(ownerId: string, input: CreateInput) {
  await assertNameFree(ownerId, input.name)
  const id = randomUUID()
  await db.insert(mcpServers).values({
    id,
    ownerId,
    name: input.name,
    transport: input.transport,
    config: input.config,
    enabled: input.enabled ?? true,
  })
  return ownedServer(ownerId, id)
}

export async function updateMcpServer(ownerId: string, id: string, input: UpdateInput) {
  await ownedServer(ownerId, id)
  if (input.name !== undefined) {
    await assertNameFree(ownerId, input.name, id)
  }
  await db
    .update(mcpServers)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.transport !== undefined ? { transport: input.transport } : {}),
      ...(input.config !== undefined ? { config: input.config } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    })
    .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
  return ownedServer(ownerId, id)
}

export async function deleteMcpServer(ownerId: string, id: string): Promise<void> {
  await ownedServer(ownerId, id)
  await db.delete(mcpServers).where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
}
