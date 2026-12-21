/**
 * @name auth-guard.ts
 * @description Server servers/biz/auth-guard.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { forbidden } from '../common/libs/app-error.js'
import { verifyAccessToken, type AccessClaims, type SubjectKind } from '../common/libs/jwt.js'
import { loadSubjectAccess } from '../widgets/access/access.service.js'

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<void>

declare module 'fastify' {
  interface FastifyInstance {
    authenticateUser: Guard
    authenticateManager: Guard
    requirePermission: (permission: string) => Guard
  }

  interface FastifyRequest {
    auth?: AccessClaims
  }
}

async function authenticate(request: FastifyRequest, reply: FastifyReply, kind: SubjectKind) {
  const header = request.headers.authorization

  if (!header?.startsWith('Bearer ')) {
    reply.code(401).send({
      error: { code: 'UNAUTHORIZED', message: 'Missing bearer token' },
    })
    return
  }

  try {
    const claims = await verifyAccessToken(header.slice('Bearer '.length), kind)
    const access = await loadSubjectAccess(kind, claims.sub)

    if (access.status === 'missing') {
      reply.code(401).send({
        error: { code: 'ACCOUNT_MISSING', message: 'Account no longer exists' },
      })
      return
    }

    if (access.status === 'disabled') {
      reply.code(403).send({
        error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled' },
      })
      return
    }

    request.auth = { ...claims, roles: access.roles, permissions: access.permissions }
  } catch {
    reply.code(401).send({
      error: { code: 'INVALID_TOKEN', message: 'Invalid or expired access token' },
    })
  }
}

export function registerAuthGuards(app: FastifyInstance): void {
  app.decorate('authenticateUser', async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticate(request, reply, 'user')
  })

  app.decorate('authenticateManager', async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticate(request, reply, 'manager')
  })

  app.decorate('requirePermission', (permission: string) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      if (!request.auth) {
        reply.code(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
        })
        return
      }

      if (!request.auth.permissions.includes(permission)) {
        const error = forbidden(`Missing permission: ${permission}`, 'MISSING_PERMISSION')
        reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } })
      }
    }
  })
}
