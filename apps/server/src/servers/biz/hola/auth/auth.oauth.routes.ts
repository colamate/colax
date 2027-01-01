/**
 * @name auth.oauth.routes.ts
 * @description Google / GitHub 登录、注册、绑定与解绑路由。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify'

import { isSqliteStorage } from '@common/database/client.js'
import { forbidden, unauthorized } from '@common/libs/app-error.js'
import { verifyAccessToken } from '@common/libs/jwt.js'
import { enforceRateLimit } from '@common/libs/rate-limit.js'
import { requestContext } from '@common/libs/request-context.js'
import { parseInput } from '@common/libs/validation.js'
import { readAuthCookie } from '@widget/host/host.cookie.js'
import { API_ROUTES } from '@biz/router.js'
import { OAuthProviderParamSchema, OAuthTicketSchema } from '@biz/hola/auth/auth.schemas.js'
import { rejectLocalAuth } from '@biz/hola/auth/local-guard.js'
import {
  bindOAuthIdentity,
  consumeOAuthTicket,
  createOAuthState,
  createOAuthTicket,
  listOAuthProviders,
  normalizeOAuthLandingApp,
  oauthLandingUrl,
  parseOAuthState,
  resolveOAuthLogin,
  unbindOAuthIdentity,
  type OAuthMode,
} from '@widget/auth/oauth.service.js'
import {
  buildAuthorizeUrl,
  exchangeOAuthProfile,
  isOAuthConfigured,
  type OAuthProvider,
} from '@widget/auth/oauth.provider.js'

function providerParam(raw: unknown): OAuthProvider {
  return parseInput(OAuthProviderParamSchema, raw)
}

async function currentUserId(request: FastifyRequest): Promise<string> {
  const cookie = readAuthCookie(request.headers.cookie)
  if (!cookie) throw unauthorized('Sign in before linking an OAuth provider', 'UNAUTHORIZED')
  const claims = await verifyAccessToken(cookie.accessToken, 'user')
  if (claims.kind !== 'user' || claims.sub !== cookie.userId) {
    throw unauthorized('Sign in before linking an OAuth provider', 'UNAUTHORIZED')
  }
  return claims.sub
}

export async function authOAuthRoutes(app: FastifyInstance): Promise<void> {
  app.get(API_ROUTES.auth.path.oauthProviders, async (request) => {
    const authHeader = request.headers.authorization
    const cookie = readAuthCookie(request.headers.cookie)
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length)
      : cookie?.accessToken
    let userId: string | undefined
    if (token) {
      try {
        const claims = await verifyAccessToken(token, 'user')
        userId = claims.sub
      } catch {
        // 无效登录态时按未登录返回全局配置状态。
      }
    }
    return { providers: await listOAuthProviders(userId) }
  })

  app.get(API_ROUTES.auth.path.oauthStart, async (request, reply) => {
    if (isSqliteStorage) rejectLocalAuth()
    const provider = providerParam((request.params as { provider: string }).provider)
    if (!isOAuthConfigured(provider)) {
      throw forbidden('OAuth provider is not configured', 'OAUTH_PROVIDER_DISABLED')
    }
    const query = request.query as { mode?: string; redirect?: string; app?: string }
    const mode: OAuthMode = query.mode === 'bind' ? 'bind' : 'login'
    const landingApp = normalizeOAuthLandingApp(query.app)
    const state = await createOAuthState(provider, mode, query.redirect, landingApp)
    return reply.code(302).header('location', buildAuthorizeUrl(provider, state)).send()
  })

  app.get(API_ROUTES.auth.path.oauthCallback, async (request, reply) => {
    if (isSqliteStorage) rejectLocalAuth()
    const provider = providerParam((request.params as { provider: string }).provider)
    const query = request.query as { code?: string; state?: string }
    const state = await parseOAuthState(query.state, provider)
    if (!query.code) throw forbidden('Missing OAuth authorization code', 'OAUTH_STATE_INVALID')
    await enforceRateLimit(`rl:oauth-callback:${request.ip}`, 30, 60)

    const profile = await exchangeOAuthProfile(provider, query.code)
    let userId: string
    if (state.m === 'bind') {
      userId = await currentUserId(request)
      await bindOAuthIdentity(provider, profile, userId)
    } else {
      const result = await resolveOAuthLogin(profile, requestContext(request))
      userId = result.user.id
    }
    const ticket = await createOAuthTicket(userId)
    const landingApp = normalizeOAuthLandingApp(state.a)
    return reply
      .code(302)
      .header('location', oauthLandingUrl(provider, state.m, ticket, state.r, landingApp))
      .send()
  })

  app.post(API_ROUTES.auth.path.oauthTicket, async (request) => {
    if (isSqliteStorage) rejectLocalAuth()
    const input = parseInput(OAuthTicketSchema, request.body)
    await enforceRateLimit(`rl:oauth-ticket:${request.ip}`, 30, 60)
    return consumeOAuthTicket(input.ticket, requestContext(request))
  })

  app.delete(
    API_ROUTES.auth.path.oauthUnbind,
    { preHandler: [app.authenticateUser] },
    async (request, reply) => {
      if (isSqliteStorage) rejectLocalAuth()
      const claims = request.auth
      if (!claims) throw new Error('authenticateUser must populate request.auth')
      const provider = providerParam((request.params as { provider: string }).provider)
      await unbindOAuthIdentity(provider, claims.sub)
      return reply.code(204).send()
    },
  )
}
