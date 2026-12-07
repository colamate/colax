import type { FastifyRequest } from 'fastify'

export interface RequestContext {
  ip?: string
  userAgent?: string
}

export function requestContext(request: FastifyRequest): RequestContext {
  const userAgent = request.headers['user-agent']

  return {
    ip: request.ip,
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 255) : undefined,
  }
}
