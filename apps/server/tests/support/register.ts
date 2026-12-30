/**
 * @name register.ts
 * @description 测试辅助：走完「注册 → 6 位码校验」闭环后返回用户与登录 tokens。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { lastVerificationMail } from '@support/mail-capture.js'

export interface VerifiedRegistration {
  id: string
  email: string
  accessToken: string
  refreshToken: string
}

/**
 * 注册并校验邮箱，返回可直接访问受保护接口的 tokens。
 *
 * @param app 测试 Fastify 实例
 * @param email 注册邮箱
 * @param password 密码，默认 `password-123`
 * @param displayName 显示名
 * @returns 用户 ID、邮箱与登录 tokens
 */
export async function registerVerifiedUser(
  app: FastifyInstance,
  email: string,
  password = 'password-123',
  displayName = 'Test User',
): Promise<VerifiedRegistration> {
  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password, displayName },
  })
  if (registered.statusCode !== 201) {
    throw new Error(`Register failed (${registered.statusCode}): ${registered.body}`)
  }
  const code = lastVerificationMail(email).code
  const verified = await app.inject({
    method: 'POST',
    url: '/auth/email/verify',
    payload: { email, code },
  })
  if (verified.statusCode !== 200) {
    throw new Error(`Email verify failed (${verified.statusCode}): ${verified.body}`)
  }
  const body = verified.json() as {
    user: { id: string; email: string }
    tokens: { accessToken: string; refreshToken: string }
  }
  return {
    id: body.user.id,
    email: body.user.email,
    accessToken: body.tokens.accessToken,
    refreshToken: body.tokens.refreshToken,
  }
}
