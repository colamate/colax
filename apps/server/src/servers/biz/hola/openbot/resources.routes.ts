/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../../common/libs/validation.js'
import { API_ROUTES } from '../../router.js'
import { IdParamsSchema, ownerIdOf } from '../../../widgets/openbot/shared.js'
import {
  CreateResourceSchema,
  ListResourcesQuerySchema,
  UpdateResourceSchema,
} from '../../../widgets/openbot/resources/resources.schemas.js'
import {
  createResource,
  deleteResource,
  listResources,
  updateResource,
} from '../../../widgets/openbot/resources/resources.service.js'

export async function resourceRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.resources.path.root, async (request) => {
    const query = parseInput(ListResourcesQuerySchema, request.query)
    return { resources: await listResources(ownerIdOf(request), query) }
  })

  app.post(API_ROUTES.resources.path.root, async (request, reply) => {
    const input = parseInput(CreateResourceSchema, request.body)
    return reply.code(201).send({ resource: await createResource(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.resources.path.byId, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateResourceSchema, request.body)
    return { resource: await updateResource(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.resources.path.byId, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteResource(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
