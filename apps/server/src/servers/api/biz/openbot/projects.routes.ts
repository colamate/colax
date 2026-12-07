/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../../common/libs/validation.js'
import { IdParamsSchema, ownerIdOf } from '../../widget/module/openbot/shared.js'
import {
  CreateProjectSchema,
  UpdateProjectSchema,
} from '../../widget/module/openbot/projects/projects.schemas.js'
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from '../../widget/module/openbot/projects/projects.service.js'

export async function projectRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get('/', async (request) => ({
    projects: await listProjects(ownerIdOf(request)),
  }))

  app.post('/', async (request, reply) => {
    const input = parseInput(CreateProjectSchema, request.body)
    return reply.code(201).send({ project: await createProject(ownerIdOf(request), input) })
  })

  app.patch('/:id', async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateProjectSchema, request.body)
    return { project: await updateProject(ownerIdOf(request), id, input) }
  })

  app.delete('/:id', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteProject(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
