/**
 * @name tasks.service.ts
 * @description Server servers/widgets/openbot/tasks/tasks.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { openbotTasks } from '@common/database/schema.js'
import { notFound } from '@common/libs/app-error.js'
import { assertAgentRefs, assertProjectRef } from '@widget/openbot/shared.js'
import type {
  CreateTaskSchema,
  ListTasksQuerySchema,
  UpdateTaskSchema,
} from '@widget/openbot/tasks/tasks.schemas.js'

type CreateInput = z.infer<typeof CreateTaskSchema>
type UpdateInput = z.infer<typeof UpdateTaskSchema>
type ListInput = z.infer<typeof ListTasksQuerySchema>

async function ownedTask(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(openbotTasks)
    .where(and(eq(openbotTasks.id, id), eq(openbotTasks.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Task not found', 'TASK_NOT_FOUND')
  }
  return row
}

export async function listTasks(ownerId: string, query: ListInput = {}) {
  const conditions = [eq(openbotTasks.ownerId, ownerId)]
  if (query.status !== undefined) {
    conditions.push(eq(openbotTasks.status, query.status))
  }
  if (query.projectId !== undefined) {
    conditions.push(eq(openbotTasks.projectId, query.projectId))
  }
  return db
    .select()
    .from(openbotTasks)
    .where(and(...conditions))
    .orderBy(desc(openbotTasks.updatedAt))
}

export async function createTask(ownerId: string, input: CreateInput) {
  await assertProjectRef(ownerId, input.projectId)
  if (input.assigneeAgentId !== undefined && input.assigneeAgentId !== null) {
    await assertAgentRefs(ownerId, [input.assigneeAgentId])
  }

  const id = randomUUID()
  await db.insert(openbotTasks).values({
    id,
    ownerId,
    title: input.title,
    description: input.description,
    projectId: input.projectId,
    assigneeAgentId: input.assigneeAgentId,
    status: input.status ?? 'todo',
    priority: input.priority ?? 'medium',
    dueAt: input.dueAt,
  })
  return ownedTask(ownerId, id)
}

export async function updateTask(ownerId: string, id: string, input: UpdateInput) {
  await ownedTask(ownerId, id)
  await assertProjectRef(ownerId, input.projectId)
  if (input.assigneeAgentId !== undefined && input.assigneeAgentId !== null) {
    await assertAgentRefs(ownerId, [input.assigneeAgentId])
  }

  await db
    .update(openbotTasks)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      ...(input.assigneeAgentId !== undefined ? { assigneeAgentId: input.assigneeAgentId } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
    })
    .where(and(eq(openbotTasks.id, id), eq(openbotTasks.ownerId, ownerId)))
  return ownedTask(ownerId, id)
}

export async function deleteTask(ownerId: string, id: string): Promise<void> {
  await ownedTask(ownerId, id)
  await db
    .delete(openbotTasks)
    .where(and(eq(openbotTasks.id, id), eq(openbotTasks.ownerId, ownerId)))
}
