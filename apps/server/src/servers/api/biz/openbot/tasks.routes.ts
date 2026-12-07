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
  CreateTaskSchema,
  ListTasksQuerySchema,
  UpdateTaskSchema,
} from '../../widget/module/openbot/tasks/tasks.schemas.js'
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from '../../widget/module/openbot/tasks/tasks.service.js'

export async function taskRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get('/', async (request) => {
    const query = parseInput(ListTasksQuerySchema, request.query)
    return { tasks: await listTasks(ownerIdOf(request), query) }
  })

  app.post('/', async (request, reply) => {
    const input = parseInput(CreateTaskSchema, request.body)
    return reply.code(201).send({ task: await createTask(ownerIdOf(request), input) })
  })

  app.patch('/:id', async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateTaskSchema, request.body)
    return { task: await updateTask(ownerIdOf(request), id, input) }
  })

  app.delete('/:id', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteTask(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
