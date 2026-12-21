/**
 * @name tasks.routes.ts
 * @description Server servers/biz/hola/openbot/tasks.routes.ts 的HTTP 路由定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../../common/libs/validation.js'
import { API_ROUTES } from '../../router.js'
import { IdParamsSchema, ownerIdOf } from '../../../widgets/openbot/shared.js'
import {
  CreateTaskSchema,
  ListTasksQuerySchema,
  UpdateTaskSchema,
} from '../../../widgets/openbot/tasks/tasks.schemas.js'
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from '../../../widgets/openbot/tasks/tasks.service.js'

export async function taskRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.tasks.path.root, async (request) => {
    const query = parseInput(ListTasksQuerySchema, request.query)
    return { tasks: await listTasks(ownerIdOf(request), query) }
  })

  app.post(API_ROUTES.tasks.path.root, async (request, reply) => {
    const input = parseInput(CreateTaskSchema, request.body)
    return reply.code(201).send({ task: await createTask(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.tasks.path.byId, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateTaskSchema, request.body)
    return { task: await updateTask(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.tasks.path.byId, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteTask(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
