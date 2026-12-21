/**
 * @name projects.test.ts
 * @description 自动化测试：openbot projects service
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../../src/servers/common/database/client.js'
import { openbotProjects, users } from '../../../../../../src/servers/common/database/schema.js'
import { AbsolutePathSchema } from '../../../../../../src/servers/widgets/openbot/shared.js'
import {
  CreateProjectSchema,
  UpdateProjectSchema,
} from '../../../../../../src/servers/widgets/openbot/projects/projects.schemas.js'
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from '../../../../../../src/servers/widgets/openbot/projects/projects.service.js'
import { closeTestDatabase, prepareDatabase } from '../../../../../support/database.js'

const PREFIX = `openbot-proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const ownerId = randomUUID()
const otherOwnerId = randomUUID()
const createdUserIds = [ownerId, otherOwnerId]

let seq = 0
function nextPath(label = 'proj'): string {
  seq += 1
  return `/tmp/${PREFIX}/${label}-${seq}`
}

async function expectAppError(promise: Promise<unknown>, statusCode: number, code: string) {
  await expect(promise).rejects.toMatchObject({ statusCode, code })
}

beforeAll(async () => {
  await prepareDatabase()
  await db.insert(users).values(
    createdUserIds.map((id, index) => ({
      id,
      email: `${PREFIX}-${index}@colax.openbot.qa.test`,
      passwordHash: 'not-used-in-service-tests',
      displayName: `OpenBot Project Owner ${index}`,
    })),
  )
})

afterAll(async () => {
  await db.delete(openbotProjects).where(inArray(openbotProjects.ownerId, createdUserIds))
  await db.delete(users).where(inArray(users.id, createdUserIds))
  await closeTestDatabase()
})

describe('openbot projects service', () => {
  it('creates a project with active status by default and returns the stored row', async () => {
    const path = nextPath('create')
    const project = await createProject(ownerId, { name: 'Hola 二开', path })

    expect(project).toMatchObject({
      ownerId,
      name: 'Hola 二开',
      path,
      status: 'active',
    })
    expect(project.id).toEqual(expect.any(String))
  })

  it('rejects a duplicate workspace path for the same owner with 409 PROJECT_PATH_TAKEN', async () => {
    const path = nextPath('dup')
    await createProject(ownerId, { name: 'First', path })

    await expectAppError(
      createProject(ownerId, { name: 'Second', path }),
      409,
      'PROJECT_PATH_TAKEN',
    )
  })

  it('allows two owners to register the same directory without leaking either row', async () => {
    const path = nextPath('shared')
    const mine = await createProject(ownerId, { name: 'Mine', path })
    const theirs = await createProject(otherOwnerId, { name: 'Theirs', path })

    expect(mine.id).not.toBe(theirs.id)
    const mineList = await listProjects(ownerId)
    const theirList = await listProjects(otherOwnerId)
    expect(mineList.map((row) => row.id)).toContain(mine.id)
    expect(mineList.map((row) => row.id)).not.toContain(theirs.id)
    expect(theirList.map((row) => row.id)).toEqual([theirs.id])
  })

  it('lists only the caller projects, newest update first', async () => {
    const first = await createProject(ownerId, { name: 'Older', path: nextPath('order-a') })
    const second = await createProject(ownerId, { name: 'Newer', path: nextPath('order-b') })
    await updateProject(ownerId, first.id, { name: 'Older, touched' })

    const list = await listProjects(ownerId)
    const ids = list.map((row) => row.id)
    expect(ids).toContain(first.id)
    expect(ids).toContain(second.id)

    const times = list.map((row) => new Date(row.updatedAt as unknown as string).getTime())
    expect(times).toEqual(times.toSorted((a, b) => b - a))
  })

  it('updates a single field without clearing the others, and supports clearing description', async () => {
    const project = await createProject(ownerId, {
      name: 'Partial',
      path: nextPath('partial'),
      description: 'keep me',
    })

    const renamed = await updateProject(ownerId, project.id, { name: 'Renamed' })
    expect(renamed).toMatchObject({ name: 'Renamed', path: project.path, description: 'keep me' })

    const cleared = await updateProject(ownerId, project.id, { description: null })
    expect(cleared.description).toBeNull()
    expect(cleared.name).toBe('Renamed')
  })

  it('moves status to archived and back without touching the path', async () => {
    const project = await createProject(ownerId, { name: 'Archivable', path: nextPath('status') })

    const archived = await updateProject(ownerId, project.id, { status: 'archived' })
    expect(archived).toMatchObject({ status: 'archived', path: project.path })

    const restored = await updateProject(ownerId, project.id, { status: 'active' })
    expect(restored.status).toBe('active')
  })

  it('rejects a path already used by another one of the caller projects', async () => {
    const taken = nextPath('taken')
    await createProject(ownerId, { name: 'Occupied', path: taken })
    const mover = await createProject(ownerId, { name: 'Mover', path: nextPath('mover') })

    await expectAppError(
      updateProject(ownerId, mover.id, { path: taken }),
      409,
      'PROJECT_PATH_TAKEN',
    )
  })

  it('allows keeping the same path when updating other fields', async () => {
    const path = nextPath('same-path')
    const project = await createProject(ownerId, { name: 'Same path', path })

    const updated = await updateProject(ownerId, project.id, { path, name: 'Same path v2' })
    expect(updated).toMatchObject({ id: project.id, path, name: 'Same path v2' })
  })

  it('hides other owners projects as 404 for update and delete', async () => {
    const foreign = await createProject(otherOwnerId, {
      name: 'Foreign',
      path: nextPath('foreign'),
    })

    await expectAppError(
      updateProject(ownerId, foreign.id, { name: 'Hijack' }),
      404,
      'PROJECT_NOT_FOUND',
    )
    await expectAppError(deleteProject(ownerId, foreign.id), 404, 'PROJECT_NOT_FOUND')
    await expectAppError(
      updateProject(ownerId, randomUUID(), { name: 'Nope' }),
      404,
      'PROJECT_NOT_FOUND',
    )
  })

  it('deletes a project and treats a second delete as 404', async () => {
    const project = await createProject(ownerId, { name: 'Temporary', path: nextPath('delete') })

    await deleteProject(ownerId, project.id)
    const list = await listProjects(ownerId)
    expect(list.map((row) => row.id)).not.toContain(project.id)

    await expectAppError(deleteProject(ownerId, project.id), 404, 'PROJECT_NOT_FOUND')
  })
})

describe('openbot project schemas', () => {
  it('accepts POSIX and Windows absolute paths only', () => {
    expect(AbsolutePathSchema.safeParse('/Users/me/code').success).toBe(true)
    expect(AbsolutePathSchema.safeParse('C:\\work\\hola').success).toBe(true)
    expect(AbsolutePathSchema.safeParse('relative/dir').success).toBe(false)
    expect(AbsolutePathSchema.safeParse('~/code').success).toBe(false)
    expect(AbsolutePathSchema.safeParse('   ').success).toBe(false)
  })

  it('trims names, caps them at 128 chars and rejects empty ones', () => {
    expect(CreateProjectSchema.parse({ name: '  Hola  ', path: '/tmp/hola' }).name).toBe('Hola')
    expect(() => CreateProjectSchema.parse({ name: '   ', path: '/tmp/hola' })).toThrow()
    expect(() => CreateProjectSchema.parse({ name: 'x'.repeat(129), path: '/tmp/hola' })).toThrow()
  })

  it('requires at least one field when updating', () => {
    expect(() => UpdateProjectSchema.parse({})).toThrow()
    expect(UpdateProjectSchema.safeParse({ status: 'archived' }).success).toBe(true)
    expect(UpdateProjectSchema.safeParse({ status: 'deleted' }).success).toBe(false)
  })
})
