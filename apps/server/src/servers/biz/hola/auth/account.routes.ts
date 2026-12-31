/**
 * @name account.routes.ts
 * @description 账号与个人中心资料接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import { getUserAccount } from '@widget/auth/auth.service.js'
import {
  getUserProfile,
  ProfileUpdateSchema,
  updateUserProfile,
} from '@widget/auth/profile.service.js'

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get(API_ROUTES.account.path.me, { preHandler: [app.authenticateUser] }, async (request) => {
    const claims = request.auth
    if (!claims) {
      throw new Error('authenticateUser must populate request.auth')
    }

    const [account, details] = await Promise.all([
      getUserAccount(claims.sub),
      getUserProfile(claims.sub),
    ])
    return { ...account, ...details }
  })

  app.get(
    API_ROUTES.account.path.profile,
    { preHandler: [app.authenticateUser] },
    async (request) => {
      const claims = request.auth
      if (!claims) throw new Error('authenticateUser must populate request.auth')
      return getUserProfile(claims.sub)
    },
  )

  app.patch(
    API_ROUTES.account.path.profile,
    { preHandler: [app.authenticateUser] },
    async (request) => {
      const claims = request.auth
      if (!claims) throw new Error('authenticateUser must populate request.auth')
      const input = parseInput(ProfileUpdateSchema, request.body)
      return updateUserProfile(claims.sub, input)
    },
  )
}
