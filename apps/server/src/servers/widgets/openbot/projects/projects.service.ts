/**
 * @name projects.service.ts
 * @description Server servers/widgets/openbot/projects/projects.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { openbotProjects } from '@common/database/schema.js'
import { conflict } from '@common/libs/app-error.js'
import { ownedProject } from '@widget/openbot/shared.js'
import {
  assertCloudWorkspaceDirectory,
  isCloudWorkspace,
} from '@widget/workspace/cloud-workspace.service.js'
import type {
  CreateProjectSchema,
  UpdateProjectSchema,
} from '@widget/openbot/projects/projects.schemas.js'

type CreateInput = z.infer<typeof CreateProjectSchema>
type UpdateInput = z.infer<typeof UpdateProjectSchema>

export async function listProjects(ownerId: string) {
  return db
    .select()
    .from(openbotProjects)
    .where(eq(openbotProjects.ownerId, ownerId))
    .orderBy(desc(openbotProjects.updatedAt))
}

export async function createProject(ownerId: string, input: CreateInput) {
  // 云端没有持久磁盘：项目路径必须位于当前用户个人目录内且由目录表记录。
  const path = isCloudWorkspace()
    ? await assertCloudWorkspaceDirectory(ownerId, input.path)
    : input.path
  const existing = await db
    .select({ id: openbotProjects.id })
    .from(openbotProjects)
    .where(and(eq(openbotProjects.ownerId, ownerId), eq(openbotProjects.path, path)))
    .limit(1)
  if (existing.length > 0) {
    throw conflict('该目录已是项目', 'PROJECT_PATH_TAKEN')
  }

  const id = randomUUID()
  await db.insert(openbotProjects).values({
    id,
    ownerId,
    name: input.name,
    path,
    description: input.description,
    status: input.status ?? 'active',
  })
  return ownedProject(ownerId, id)
}

export async function updateProject(ownerId: string, id: string, input: UpdateInput) {
  await ownedProject(ownerId, id)

  const nextPath =
    input.path === undefined
      ? undefined
      : isCloudWorkspace()
        ? await assertCloudWorkspaceDirectory(ownerId, input.path)
        : input.path

  if (nextPath !== undefined) {
    const existing = await db
      .select({ id: openbotProjects.id })
      .from(openbotProjects)
      .where(and(eq(openbotProjects.ownerId, ownerId), eq(openbotProjects.path, nextPath)))
      .limit(1)
    if (existing.length > 0 && existing[0]?.id !== id) {
      throw conflict('该目录已是项目', 'PROJECT_PATH_TAKEN')
    }
  }

  await db
    .update(openbotProjects)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(nextPath !== undefined ? { path: nextPath } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    })
    .where(and(eq(openbotProjects.id, id), eq(openbotProjects.ownerId, ownerId)))

  return ownedProject(ownerId, id)
}

export async function deleteProject(ownerId: string, id: string): Promise<void> {
  await ownedProject(ownerId, id)
  await db
    .delete(openbotProjects)
    .where(and(eq(openbotProjects.id, id), eq(openbotProjects.ownerId, ownerId)))
}
