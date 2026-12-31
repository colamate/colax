/**
 * @name hub.routes.ts
 * @description Hub 用户侧路由：目录、发布、安装、需求池与场景模版。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { unauthorized } from '@common/libs/app-error.js'
import { enforceRateLimit } from '@common/libs/rate-limit.js'
import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import {
  CreateHubAssetSchema,
  CreateHubCommentSchema,
  CreateHubRequirementSchema,
  CreateHubTemplateSchema,
  HubAssetQuerySchema,
  HubRequirementQuerySchema,
  HubTemplateQuerySchema,
  InstallHubAssetSchema,
  StartHubTemplateSchema,
  UpdateHubAssetSchema,
  UpdateHubTemplateSchema,
} from '@widget/hub/hub.schemas.js'
import {
  createHubAsset,
  createHubAssetVersion,
  deleteHubAsset,
  getHubAsset,
  listHubAssets,
  submitHubAsset,
  updateHubAsset,
} from '@widget/hub/hub.service.js'
import {
  installHubAsset,
  listHubInstallations,
  uninstallHubInstallation,
  updateHubInstallation,
} from '@widget/hub/hub.install.service.js'
import {
  createHubRequirement,
  createHubRequirementComment,
  deleteHubRequirement,
  getHubRequirement,
  listHubRequirements,
  toggleHubRequirementVote,
} from '@widget/hub/hub.requirement.service.js'
import {
  createHubTemplate,
  deleteHubTemplate,
  listHubTemplates,
  startHubTemplate,
  updateHubTemplate,
} from '@widget/hub/template.service.js'

function requiredUserId(request: { auth?: { sub?: string } }): string {
  const id = request.auth?.sub
  if (id === undefined) throw unauthorized('请先登录', 'UNAUTHORIZED')
  return id
}

function clientIp(request: { ip: string }): string {
  return request.ip
}

/** 注册 Hub 用户侧与匿名可读路由；写操作均使用 JWT `sub` 归属。 */
export async function hubRoutes(app: FastifyInstance): Promise<void> {
  const p = API_ROUTES.hub.path

  app.get(p.assets, async (request) => {
    const query = parseInput(HubAssetQuerySchema, request.query)
    return listHubAssets(query, request.auth?.sub)
  })

  app.get(p.asset, async (request) => {
    const { id } = request.params as { id: string }
    const viewer =
      request.auth?.kind === 'manager'
        ? { kind: 'manager' as const }
        : { kind: 'user' as const, id: request.auth?.sub }
    return getHubAsset(id, viewer)
  })

  app.post(p.assets, { preHandler: app.authenticateUser }, async (request, reply) => {
    await enforceRateLimit(`hub:publish:${requiredUserId(request)}`, 10, 60)
    const input = parseInput(CreateHubAssetSchema, request.body)
    return reply
      .code(201)
      .send({ asset: await createHubAsset(requiredUserId(request), input, clientIp(request)) })
  })

  app.patch(p.asset, { preHandler: app.authenticateUser }, async (request) => {
    await enforceRateLimit(`hub:publish:${requiredUserId(request)}`, 10, 60)
    const { id } = request.params as { id: string }
    const input = parseInput(UpdateHubAssetSchema, request.body)
    return { asset: await updateHubAsset(requiredUserId(request), id, input, clientIp(request)) }
  })

  app.delete(p.asset, { preHandler: app.authenticateUser }, async (request, reply) => {
    const { id } = request.params as { id: string }
    await deleteHubAsset(requiredUserId(request), id, clientIp(request))
    return reply.code(204).send()
  })

  app.post(p.assetSubmit, { preHandler: app.authenticateUser }, async (request) => {
    await enforceRateLimit(`hub:publish:${requiredUserId(request)}`, 10, 60)
    const { id } = request.params as { id: string }
    return { asset: await submitHubAsset(requiredUserId(request), id, clientIp(request)) }
  })

  app.post(p.assetVersions, { preHandler: app.authenticateUser }, async (request, reply) => {
    await enforceRateLimit(`hub:publish:${requiredUserId(request)}`, 10, 60)
    const { id } = request.params as { id: string }
    const body = request.body as Record<string, unknown>
    const version = typeof body?.version === 'string' ? body.version : ''
    const manifest = body?.manifest
    if (
      !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version) ||
      manifest === null ||
      typeof manifest !== 'object' ||
      Array.isArray(manifest)
    ) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '需要合法 version 与 manifest 对象' },
      })
    }
    return reply.code(201).send({
      asset: await createHubAssetVersion(
        requiredUserId(request),
        id,
        {
          version,
          manifest: manifest as Record<string, unknown>,
          changelog: typeof body.changelog === 'string' ? body.changelog : null,
        },
        clientIp(request),
      ),
    })
  })

  app.post(p.assetInstall, { preHandler: app.authenticateUser }, async (request) => {
    await enforceRateLimit(`hub:install:${requiredUserId(request)}`, 30, 60)
    const { id } = request.params as { id: string }
    const input = parseInput(InstallHubAssetSchema, request.body ?? {})
    return installHubAsset(requiredUserId(request), id, input, clientIp(request))
  })

  app.get(p.installations, { preHandler: app.authenticateUser }, async (request) => ({
    items: await listHubInstallations(requiredUserId(request)),
  }))

  app.post(p.installation, { preHandler: app.authenticateUser }, async (request) => {
    await enforceRateLimit(`hub:install:${requiredUserId(request)}`, 30, 60)
    const { id } = request.params as { id: string }
    const input = parseInput(InstallHubAssetSchema, request.body ?? {})
    return updateHubInstallation(requiredUserId(request), id, input, clientIp(request))
  })

  app.delete(p.installation, { preHandler: app.authenticateUser }, async (request, reply) => {
    const { id } = request.params as { id: string }
    await uninstallHubInstallation(requiredUserId(request), id, clientIp(request))
    return reply.code(204).send()
  })

  app.get(p.requirements, async (request) =>
    listHubRequirements(parseInput(HubRequirementQuerySchema, request.query)),
  )

  app.get(p.requirement, async (request) => {
    const { id } = request.params as { id: string }
    return getHubRequirement(id)
  })

  app.post(p.requirements, { preHandler: app.authenticateUser }, async (request, reply) => {
    const input = parseInput(CreateHubRequirementSchema, request.body)
    return reply.code(201).send({
      requirement: await createHubRequirement(requiredUserId(request), input, clientIp(request)),
    })
  })

  app.delete(p.requirement, { preHandler: app.authenticateUser }, async (request, reply) => {
    const { id } = request.params as { id: string }
    await deleteHubRequirement({ kind: 'user', id: requiredUserId(request) }, id, clientIp(request))
    return reply.code(204).send()
  })

  app.post(p.requirementVote, { preHandler: app.authenticateUser }, async (request) => {
    await enforceRateLimit(`hub:vote:${requiredUserId(request)}`, 60, 60)
    const { id } = request.params as { id: string }
    return toggleHubRequirementVote(requiredUserId(request), id, clientIp(request))
  })

  app.get(p.requirementComments, async (request) => {
    const { id } = request.params as { id: string }
    return { items: (await getHubRequirement(id)).comments }
  })

  app.post(p.requirementComments, { preHandler: app.authenticateUser }, async (request, reply) => {
    await enforceRateLimit(`hub:comment:${requiredUserId(request)}`, 60, 60)
    const { id } = request.params as { id: string }
    const input = parseInput(CreateHubCommentSchema, request.body)
    return reply.code(201).send({
      comment: await createHubRequirementComment(
        { kind: 'user', id: requiredUserId(request) },
        id,
        input,
        clientIp(request),
      ),
    })
  })

  app.get(p.templates, { preHandler: app.authenticateUser }, async (request) => ({
    items: await listHubTemplates(
      requiredUserId(request),
      parseInput(HubTemplateQuerySchema, request.query),
    ),
  }))

  app.post(p.templates, { preHandler: app.authenticateUser }, async (request, reply) => {
    const input = parseInput(CreateHubTemplateSchema, request.body)
    return reply
      .code(201)
      .send({ template: await createHubTemplate(requiredUserId(request), input) })
  })

  app.patch(p.template, { preHandler: app.authenticateUser }, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(UpdateHubTemplateSchema, request.body)
    return { template: await updateHubTemplate(requiredUserId(request), id, input) }
  })

  app.delete(p.template, { preHandler: app.authenticateUser }, async (request, reply) => {
    const { id } = request.params as { id: string }
    await deleteHubTemplate(requiredUserId(request), id)
    return reply.code(204).send()
  })

  app.post(p.templateStart, { preHandler: app.authenticateUser }, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(StartHubTemplateSchema, request.body ?? {})
    return startHubTemplate(requiredUserId(request), id, input, clientIp(request))
  })
}
