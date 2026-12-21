/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { enforceRateLimit } from '../../common/libs/rate-limit.js'
import { requestContext } from '../../common/libs/request-context.js'
import { parseInput } from '../../common/libs/validation.js'
import { LoginSchema, RefreshSchema } from '../hola/auth/auth.schemas.js'
import { API_ROUTES } from '../router.js'
import {
  getManagerAccount,
  loginManager,
  refreshSession,
  revokeSession,
} from '../../widgets/auth/auth.service.js'

/** Manager sign-in and session routes. Mounted under `/manager`. */
export async function managerRoutes(app: FastifyInstance): Promise<void> {
  app.post(API_ROUTES.manager.path.authLogin, async (request) => {
    const input = parseInput(LoginSchema, request.body)
    await enforceRateLimit(`rl:manager-login:${request.ip}:${input.email}`, 10, 60)

    return loginManager(input.email, input.password, requestContext(request))
  })

  app.post(API_ROUTES.manager.path.authRefresh, async (request) => {
    const input = parseInput(RefreshSchema, request.body)
    await enforceRateLimit(`rl:manager-refresh:${request.ip}`, 30, 60)

    return { tokens: await refreshSession('manager', input.refreshToken, requestContext(request)) }
  })

  app.post(API_ROUTES.manager.path.authLogout, async (request, reply) => {
    const input = parseInput(RefreshSchema, request.body)
    await revokeSession(input.refreshToken)

    return reply.code(204).send()
  })

  app.get(
    API_ROUTES.manager.path.me,
    { preHandler: [app.authenticateManager] },
    async (request) => {
      const claims = request.auth
      if (!claims) {
        throw new Error('authenticateManager must populate request.auth')
      }

      return getManagerAccount(claims.sub)
    },
  )
}
