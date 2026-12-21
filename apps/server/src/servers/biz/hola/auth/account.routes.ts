/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { getUserAccount } from '../../../widgets/auth/auth.service.js'
import { API_ROUTES } from '../../router.js'

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get(API_ROUTES.account.path.me, { preHandler: [app.authenticateUser] }, async (request) => {
    const claims = request.auth
    if (!claims) {
      throw new Error('authenticateUser must populate request.auth')
    }

    return getUserAccount(claims.sub)
  })
}
