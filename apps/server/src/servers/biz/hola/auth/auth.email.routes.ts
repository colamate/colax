/**
 * @name auth.email.routes.ts
 * @description 邮箱 6 位验证码 / 链接校验、重发与换邮箱接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { isSqliteStorage } from '@common/database/client.js'
import { enforceRateLimit } from '@common/libs/rate-limit.js'
import { requestContext } from '@common/libs/request-context.js'
import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import {
  EmailChangeConfirmSchema,
  EmailChangeRequestSchema,
  EmailCodeSchema,
  EmailResendSchema,
  EmailVerifySchema,
} from '@biz/hola/auth/auth.schemas.js'
import { rejectLocalAuth } from '@biz/hola/auth/local-guard.js'
import { accessOrThrow, getUserAccount, issueTokens } from '@widget/auth/auth.service.js'
import {
  confirmEmailChange,
  issueRegistrationCode,
  requestEmailChange,
  resendRegistrationVerification,
  verifyRegistration,
} from '@widget/auth/email-verification.service.js'

export async function authEmailRoutes(app: FastifyInstance): Promise<void> {
  app.post(API_ROUTES.auth.path.emailCode, async (request) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(EmailCodeSchema, request.body)
    await enforceRateLimit(`rl:register-code:${request.ip}:${input.email}`, 5, 60)
    return issueRegistrationCode(input.email)
  })
  app.post(API_ROUTES.auth.path.emailVerify, async (request) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(EmailVerifySchema, request.body)
    await enforceRateLimit(`rl:email-verify:${request.ip}:${input.email}`, 20, 60)

    const { userId } = await verifyRegistration(input.email, input.code, input.token)
    const subject = await accessOrThrow('user', userId)
    const { user } = await getUserAccount(userId)
    return { user, tokens: await issueTokens(subject, requestContext(request)) }
  })

  app.post(API_ROUTES.auth.path.emailResend, async (request, reply) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(EmailResendSchema, request.body)
    await enforceRateLimit(`rl:email-resend:${request.ip}:${input.email}`, 5, 60)

    await resendRegistrationVerification(input.email)
    return reply.code(204).send()
  })

  app.post(
    API_ROUTES.auth.path.emailChangeRequest,
    { preHandler: [app.authenticateUser] },
    async (request, reply) => {
      if (isSqliteStorage) rejectLocalAuth()
      const claims = request.auth
      if (!claims) throw new Error('authenticateUser must populate request.auth')
      const input = parseInput(EmailChangeRequestSchema, request.body)
      await enforceRateLimit(`rl:email-change:${claims.sub}`, 5, 60)

      await requestEmailChange(claims.sub, input.newEmail)
      return reply.code(204).send()
    },
  )

  app.post(
    API_ROUTES.auth.path.emailChangeConfirm,
    { preHandler: [app.authenticateUser] },
    async (request) => {
      if (isSqliteStorage) rejectLocalAuth()
      const claims = request.auth
      if (!claims) throw new Error('authenticateUser must populate request.auth')
      const input = parseInput(EmailChangeConfirmSchema, request.body)
      await enforceRateLimit(`rl:email-change-confirm:${claims.sub}`, 20, 60)

      await confirmEmailChange(claims.sub, input.newEmail, input.code, input.token)
      const { user } = await getUserAccount(claims.sub)
      return { user }
    },
  )
}
