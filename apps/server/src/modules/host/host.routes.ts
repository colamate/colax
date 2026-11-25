import type { FastifyInstance } from 'fastify'

import { ensureUserHost } from './host.service.js'

/**
 * Resolve the caller's own Harness Host. The user id comes from the verified
 * JWT, never from the request body, so a caller can only ever be routed to a
 * Host that serves their own sessions.
 */
export async function hostRoutes(app: FastifyInstance): Promise<void> {
  app.post('/ensure', { preHandler: [app.authenticateUser] }, async (request) => {
    const userId = request.auth?.sub
    if (userId === undefined) {
      throw new Error('authenticateUser must populate request.auth')
    }

    return { host: await ensureUserHost(userId) }
  })
}
