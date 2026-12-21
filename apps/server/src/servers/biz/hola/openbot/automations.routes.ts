/**
 * @name automations.routes.ts
 * @description Server servers/biz/hola/openbot/automations.routes.ts 的HTTP 路由定义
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
  CreateAutomationSchema,
  UpdateAutomationSchema,
} from '../../../widgets/openbot/automations/automations.schemas.js'
import {
  createAutomation,
  deleteAutomation,
  listAutomations,
  runAutomation,
  updateAutomation,
} from '../../../widgets/openbot/automations/automations.service.js'

export async function automationRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.automations.path.root, async (request) => {
    return { automations: await listAutomations(ownerIdOf(request)) }
  })

  app.post(API_ROUTES.automations.path.root, async (request, reply) => {
    const input = parseInput(CreateAutomationSchema, request.body)
    return reply.code(201).send({ automation: await createAutomation(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.automations.path.byId, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateAutomationSchema, request.body)
    return { automation: await updateAutomation(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.automations.path.byId, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteAutomation(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.post(API_ROUTES.automations.path.run, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const result = await runAutomation(ownerIdOf(request), id)
    return reply.code(201).send(result)
  })
}
