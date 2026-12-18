/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../../common/libs/validation.js'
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

  app.get('/', async (request) => {
    return { automations: await listAutomations(ownerIdOf(request)) }
  })

  app.post('/', async (request, reply) => {
    const input = parseInput(CreateAutomationSchema, request.body)
    return reply.code(201).send({ automation: await createAutomation(ownerIdOf(request), input) })
  })

  app.patch('/:id', async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateAutomationSchema, request.body)
    return { automation: await updateAutomation(ownerIdOf(request), id, input) }
  })

  app.delete('/:id', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteAutomation(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.post('/:id/run', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const result = await runAutomation(ownerIdOf(request), id)
    return reply.code(201).send(result)
  })
}
