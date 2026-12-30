/**
 * @name auth.routes.ts
 * @description Server servers/biz/hola/auth/auth.routes.ts 的HTTP 路由定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { isSqliteStorage } from '@common/database/client.js'
import { AppError } from '@common/libs/app-error.js'
import { enforceRateLimit } from '@common/libs/rate-limit.js'
import { requestContext } from '@common/libs/request-context.js'
import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import { LoginSchema, RefreshSchema, RegisterSchema } from '@biz/hola/auth/auth.schemas.js'
import { rejectLocalAuth } from '@biz/hola/auth/local-guard.js'
import { isMailConfigured } from '@widget/auth/mail.service.js'
import { issueEmailVerification } from '@widget/auth/email-verification.service.js'
import {
  loginUser,
  refreshSession,
  registerUser,
  revokeSession,
} from '@widget/auth/auth.service.js'

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(API_ROUTES.auth.path.register, async (request, reply) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(RegisterSchema, request.body)
    if (!isMailConfigured()) {
      throw new AppError(503, 'MAIL_NOT_CONFIGURED', '邮箱验证邮件渠道尚未配置')
    }
    await enforceRateLimit(`rl:register:${request.ip}:${input.email}`, 5, 60)

    const result = await registerUser(input)
    await issueEmailVerification(input.email, result.user.id, 'register')
    return reply.code(201).send(result)
  })

  app.post(API_ROUTES.auth.path.login, async (request) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(LoginSchema, request.body)
    await enforceRateLimit(`rl:login:${request.ip}:${input.email}`, 10, 60)

    return loginUser(input.email, input.password, requestContext(request))
  })

  app.post(API_ROUTES.auth.path.refresh, async (request) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(RefreshSchema, request.body)
    await enforceRateLimit(`rl:refresh:${request.ip}`, 30, 60)

    return { tokens: await refreshSession('user', input.refreshToken, requestContext(request)) }
  })

  app.post(API_ROUTES.auth.path.logout, async (request, reply) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(RefreshSchema, request.body)
    await revokeSession(input.refreshToken)

    return reply.code(204).send()
  })
}
