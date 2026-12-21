/**
 * @name host.routes.ts
 * @description Header the reverse proxy reads to pick the per-user upstream port.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { forbidden } from '../../../common/libs/app-error.js'
import { parseInput } from '../../../common/libs/validation.js'
import { verifyAccessToken } from '../../../common/libs/jwt.js'
import { loadSubjectAccess } from '../../../widgets/access/access.service.js'
import { readAuthCookie } from '../../../widgets/host/host.cookie.js'
import { ensureUserHost } from '../../../widgets/host/host.service.js'
import { API_ROUTES } from '../../router.js'
import { z } from 'zod'

const EnsureHostSchema = z.object({
  workspaceDir: z.string().trim().min(1).max(1024).optional(),
})

/** Header the reverse proxy reads to pick the per-user upstream port. */
export const HOST_PORT_HEADER = 'x-colax-host-port'

/**
 * Resolve the caller's own Harness Host. The user id comes from the verified
 * JWT, never from the request body, so a caller can only ever be routed to a
 * Host that serves their own sessions.
 */
export async function hostRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    API_ROUTES.hosts.path.ensure,
    { preHandler: [app.authenticateUser] },
    async (request) => {
      const userId = request.auth?.sub
      if (userId === undefined) {
        throw new Error('authenticateUser must populate request.auth')
      }
      const input = parseInput(EnsureHostSchema, request.body ?? {})

      return { host: await ensureUserHost(userId, input.workspaceDir) }
    },
  )

  /**
   * Internal route used by nginx `auth_request`. The browser never calls it:
   * nginx forwards the shared auth cookie, gets the signed-in user's Host port
   * back as a header, and proxies the original request to that port. Answering
   * 401/403 sends the request to the shared sign-in gate instead.
   */
  app.get(API_ROUTES.hosts.path.route, async (request, reply) => {
    reply.header('cache-control', 'no-store')

    const session = readAuthCookie(request.headers.cookie)
    if (session === undefined) {
      reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'No session cookie' } })
      return
    }

    let userId: string
    try {
      const claims = await verifyAccessToken(session.accessToken, 'user')
      // The cookie claims an owner; a token for someone else must never route
      // this request into the wrong Host.
      if (claims.sub !== session.userId) {
        reply.code(401).send({ error: { code: 'INVALID_TOKEN', message: 'Session mismatch' } })
        return
      }
      userId = claims.sub
    } catch {
      reply.code(401).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid access token' } })
      return
    }

    const access = await loadSubjectAccess('user', userId)
    if (access.status === 'missing') {
      reply.code(401).send({ error: { code: 'ACCOUNT_MISSING', message: 'Account is gone' } })
      return
    }
    if (access.status === 'disabled') {
      const error = forbidden('Account is disabled', 'ACCOUNT_DISABLED')
      reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } })
      return
    }

    const host = await ensureUserHost(userId)
    reply.header(HOST_PORT_HEADER, new URL(host.url).port).code(204).send()
  })
}
