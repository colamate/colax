/**
 * @name hub.admin.routes.ts
 * @description Hub 管理员审核、下架与需求分诊路由，强制 manager JWT。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { badRequest, unauthorized } from '@common/libs/app-error.js'
import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import { ReviewHubAssetSchema, UpdateHubRequirementSchema } from '@widget/hub/hub.schemas.js'
import { deprecateHubAsset, listHubReviews, reviewHubAsset } from '@widget/hub/hub.service.js'
import { deleteHubRequirement, updateHubRequirement } from '@widget/hub/hub.requirement.service.js'

function managerId(request: { auth?: { sub?: string } }): string {
  const id = request.auth?.sub
  if (id === undefined) throw unauthorized('需要管理员登录', 'UNAUTHORIZED')
  return id
}

/** 注册管理员路由；与用户 JWT 严格隔离。 */
export async function hubAdminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateManager)
  const p = API_ROUTES.hub.path

  app.get(p.reviews, async (request) => {
    const query = request.query as { status?: string }
    const status = query.status
    if (
      status !== undefined &&
      status !== 'pending_review' &&
      status !== 'published' &&
      status !== 'rejected' &&
      status !== 'deprecated'
    ) {
      throw badRequest('审核状态筛选不合法', 'VALIDATION_ERROR')
    }
    return { items: await listHubReviews(status ?? 'pending_review') }
  })

  app.post(p.review, async (request) => {
    const { assetId } = request.params as { assetId: string }
    const input = parseInput(ReviewHubAssetSchema, request.body)
    return { asset: await reviewHubAsset(managerId(request), assetId, input, request.ip) }
  })

  app.post(p.deprecate, async (request) => {
    const { id } = request.params as { id: string }
    const body = request.body as { reason?: unknown }
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
    if (reason.length < 1 || reason.length > 1000) {
      throw badRequest('下架必须填写 1-1000 字原因', 'HUB_REVIEW_COMMENT_REQUIRED')
    }
    return { asset: await deprecateHubAsset(managerId(request), id, reason, request.ip) }
  })

  app.patch(p.requirementAdmin, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(UpdateHubRequirementSchema, request.body)
    return { requirement: await updateHubRequirement(managerId(request), id, input, request.ip) }
  })

  app.delete(p.requirementAdmin, async (request, reply) => {
    const { id } = request.params as { id: string }
    await deleteHubRequirement({ kind: 'manager', id: managerId(request) }, id, request.ip)
    return reply.code(204).send()
  })
}
