/**
 * @name providers.routes.ts
 * @description 供应商 CRUD 路由；凭据只写不读，所有查询按 owner 隔离。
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
  CreateProviderSchema,
  TestProviderSchema,
  UpdateProviderSchema,
} from '../../../widgets/openbot/providers/providers.schemas.js'
import {
  createProvider,
  deleteProvider,
  listProviderKinds,
  listProviders,
  testProviderConnection,
  updateProvider,
} from '../../../widgets/openbot/providers/providers.service.js'
import { listVendors } from '../../../widgets/openbot/providers/vendors.catalog.js'

/** 供应商 CRUD 路由；凭据只写不读，所有查询按 owner 隔离。 */
export async function providerRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.providers.path.vendors, async () => ({ vendors: listVendors() }))

  app.get(API_ROUTES.providers.path.kinds, async () => ({ kinds: listProviderKinds() }))

  app.post(API_ROUTES.providers.path.test, async (request) => {
    const input = parseInput(TestProviderSchema, request.body ?? {})
    return testProviderConnection(ownerIdOf(request), input)
  })

  app.get(API_ROUTES.providers.path.root, async (request) => ({
    providers: await listProviders(ownerIdOf(request)),
  }))

  app.post(API_ROUTES.providers.path.root, async (request, reply) => {
    const input = parseInput(CreateProviderSchema, request.body)
    return reply.code(201).send({ provider: await createProvider(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.providers.path.byId, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateProviderSchema, request.body)
    return { provider: await updateProvider(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.providers.path.byId, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteProvider(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
