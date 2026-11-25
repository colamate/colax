import type { FastifyInstance } from 'fastify'

import { getUserAccount } from './auth.service.js'

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me', { preHandler: [app.authenticateUser] }, async (request) => {
    const claims = request.auth
    if (!claims) {
      throw new Error('authenticateUser must populate request.auth')
    }

    return getUserAccount(claims.sub)
  })
}
