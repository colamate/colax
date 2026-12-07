/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { getUserAccount } from '../../widget/module/auth/auth.service.js'

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me', { preHandler: [app.authenticateUser] }, async (request) => {
    const claims = request.auth
    if (!claims) {
      throw new Error('authenticateUser must populate request.auth')
    }

    return getUserAccount(claims.sub)
  })
}
