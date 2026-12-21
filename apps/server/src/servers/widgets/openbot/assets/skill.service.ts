/**
 * @name skill.service.ts
 * @description Server servers/widgets/openbot/assets/skill.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, ne } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '../../../common/database/client.js'
import { skills } from '../../../common/database/schema.js'
import { conflict, notFound } from '../../../common/libs/app-error.js'
import type { CreateSkillSchema, UpdateSkillSchema } from './assets.schemas.js'

type CreateInput = z.infer<typeof CreateSkillSchema>
type UpdateInput = z.infer<typeof UpdateSkillSchema>

async function ownedSkill(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(skills)
    .where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Skill not found', 'SKILL_NOT_FOUND')
  }
  return row
}

async function assertNameFree(ownerId: string, name: string, exceptId?: string): Promise<void> {
  const conditions = [eq(skills.ownerId, ownerId), eq(skills.name, name)]
  if (exceptId !== undefined) {
    conditions.push(ne(skills.id, exceptId))
  }
  const [row] = await db
    .select({ id: skills.id })
    .from(skills)
    .where(and(...conditions))
    .limit(1)
  if (row !== undefined) {
    throw conflict('同名 Skill 已存在', 'SKILL_NAME_TAKEN')
  }
}

export async function listSkills(ownerId: string) {
  return db.select().from(skills).where(eq(skills.ownerId, ownerId)).orderBy(desc(skills.updatedAt))
}

export async function createSkill(ownerId: string, input: CreateInput) {
  await assertNameFree(ownerId, input.name)
  const id = randomUUID()
  await db.insert(skills).values({
    id,
    ownerId,
    name: input.name,
    source: input.source ?? 'local',
    config: input.config,
    enabled: input.enabled ?? true,
  })
  return ownedSkill(ownerId, id)
}

export async function updateSkill(ownerId: string, id: string, input: UpdateInput) {
  await ownedSkill(ownerId, id)
  if (input.name !== undefined) {
    await assertNameFree(ownerId, input.name, id)
  }
  await db
    .update(skills)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.source !== undefined ? { source: input.source } : {}),
      ...(input.config !== undefined ? { config: input.config } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    })
    .where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
  return ownedSkill(ownerId, id)
}

export async function deleteSkill(ownerId: string, id: string): Promise<void> {
  await ownedSkill(ownerId, id)
  await db.delete(skills).where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
}
