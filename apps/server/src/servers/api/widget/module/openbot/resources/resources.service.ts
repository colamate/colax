/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '../../../../../common/database/client.js'
import { openbotResources } from '../../../../../common/database/schema.js'
import { notFound } from '../../../../../common/libs/app-error.js'
import { assertProjectRef } from '../shared.js'
import type {
  CreateResourceSchema,
  ListResourcesQuerySchema,
  UpdateResourceSchema,
} from './resources.schemas.js'

type CreateInput = z.infer<typeof CreateResourceSchema>
type UpdateInput = z.infer<typeof UpdateResourceSchema>
type ListInput = z.infer<typeof ListResourcesQuerySchema>

async function ownedResource(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(openbotResources)
    .where(and(eq(openbotResources.id, id), eq(openbotResources.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Resource not found', 'RESOURCE_NOT_FOUND')
  }
  return row
}

export async function listResources(ownerId: string, query: ListInput = {}) {
  const conditions = [eq(openbotResources.ownerId, ownerId)]
  if (query.kind !== undefined) {
    conditions.push(eq(openbotResources.kind, query.kind))
  }
  if (query.projectId !== undefined) {
    conditions.push(eq(openbotResources.projectId, query.projectId))
  }
  return db
    .select()
    .from(openbotResources)
    .where(and(...conditions))
    .orderBy(desc(openbotResources.updatedAt))
}

export async function createResource(ownerId: string, input: CreateInput) {
  await assertProjectRef(ownerId, input.projectId)
  const id = randomUUID()
  await db.insert(openbotResources).values({
    id,
    ownerId,
    name: input.name,
    kind: input.kind ?? 'file',
    location: input.location,
    description: input.description,
    projectId: input.projectId,
  })
  return ownedResource(ownerId, id)
}

export async function updateResource(ownerId: string, id: string, input: UpdateInput) {
  await ownedResource(ownerId, id)
  await assertProjectRef(ownerId, input.projectId)
  await db
    .update(openbotResources)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
    })
    .where(and(eq(openbotResources.id, id), eq(openbotResources.ownerId, ownerId)))
  return ownedResource(ownerId, id)
}

export async function deleteResource(ownerId: string, id: string): Promise<void> {
  await ownedResource(ownerId, id)
  await db
    .delete(openbotResources)
    .where(and(eq(openbotResources.id, id), eq(openbotResources.ownerId, ownerId)))
}
