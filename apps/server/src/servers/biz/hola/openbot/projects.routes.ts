/**
 * @name projects.routes.ts
 * @description Server servers/biz/hola/openbot/projects.routes.ts 的HTTP 路由定义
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
  CreateProjectSchema,
  UpdateProjectSchema,
} from '../../../widgets/openbot/projects/projects.schemas.js'
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from '../../../widgets/openbot/projects/projects.service.js'

export async function projectRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.projects.path.root, async (request) => ({
    projects: await listProjects(ownerIdOf(request)),
  }))

  app.post(API_ROUTES.projects.path.root, async (request, reply) => {
    const input = parseInput(CreateProjectSchema, request.body)
    return reply.code(201).send({ project: await createProject(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.projects.path.byId, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateProjectSchema, request.body)
    return { project: await updateProject(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.projects.path.byId, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteProject(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
