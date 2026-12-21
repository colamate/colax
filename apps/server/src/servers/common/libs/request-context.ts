/**
 * @name request-context.ts
 * @description Server servers/common/libs/request-context.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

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
