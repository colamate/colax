/**
 * @name oauth.service.ts
 * @description OAuth state / 一次性票据、身份归并、绑定与解绑。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, eq, gt, isNull } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { oauthIdentities, oauthTickets, userRoles, users } from '@common/database/schema.js'
import { badRequest, conflict, forbidden, unauthorized } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import { randomToken, sha256Hex, signState, verifyState } from '@common/libs/secret.js'
import type { RequestContext } from '@common/libs/request-context.js'
import {
  accessOrThrow,
  issueTokens,
  type AuthTokens,
  type PublicAccount,
} from '@widget/auth/auth.service.js'
import {
  isOAuthConfigured,
  OAUTH_PROVIDERS,
  type OAuthProfile,
  type OAuthProvider,
} from '@widget/auth/oauth.provider.js'

const STATE_TTL_MS = 10 * 60 * 1000
const TICKET_TTL_MS = 5 * 60 * 1000
const DEFAULT_USER_ROLE = 'user'

export type OAuthMode = 'login' | 'bind'
/** OAuth 完成后要回到的前端应用；决定一次性票据落到 Hola 还是 ucenter。 */
export type OAuthLandingApp = 'hola' | 'ucenter'

interface StatePayload {
  p: OAuthProvider
  m: OAuthMode
  r: string
  n: string
  e: number
  /** 落地应用；旧 state 没有该字段时按 ucenter 处理，保持向后兼容。 */
  a?: OAuthLandingApp
}

/**
 * 规范化 OAuth 落地应用参数，拒绝未知值并回退 ucenter，避免开放重定向。
 *
 * @param raw 查询参数中的 app 值
 * @returns 受支持的落地应用标识
 */
export function normalizeOAuthLandingApp(raw: string | undefined): OAuthLandingApp {
  return raw === 'hola' ? 'hola' : 'ucenter'
}

/** 限制回调后的跳转目标，仅允许站内相对路径，防止开放重定向。 */
export function safeRedirectTarget(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/auth/oauth/')) {
    return '/'
  }
  return raw
}

/** 生成带 HMAC 签名的短期 OAuth state。 */
export async function createOAuthState(
  provider: OAuthProvider,
  mode: OAuthMode,
  redirect: string | undefined,
  app: OAuthLandingApp = 'ucenter',
): Promise<string> {
  const payload: StatePayload = {
    p: provider,
    m: mode,
    r: safeRedirectTarget(redirect),
    n: randomToken(12),
    e: Date.now() + STATE_TTL_MS,
    a: normalizeOAuthLandingApp(app),
  }
  const encoded = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return `${encoded}.${await signState(encoded)}`
}

/** 校验 state 签名、有效期与 provider 一致性。 */
export async function parseOAuthState(
  raw: string | undefined,
  provider: OAuthProvider,
): Promise<StatePayload> {
  if (!raw) throw badRequest('Invalid OAuth state', 'OAUTH_STATE_INVALID')
  const [encoded, signature] = raw.split('.')
  if (!encoded || !signature || !(await verifyState(encoded, signature))) {
    throw badRequest('Invalid OAuth state', 'OAUTH_STATE_INVALID')
  }
  let payload: StatePayload
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
    payload = JSON.parse(atob(normalized)) as StatePayload
  } catch {
    throw badRequest('Invalid OAuth state', 'OAUTH_STATE_INVALID')
  }
  if (payload.p !== provider || payload.e < Date.now()) {
    throw badRequest('Invalid OAuth state', 'OAUTH_STATE_INVALID')
  }
  return payload
}

/** 生成一次性登录票据，避免把 access token 放入跳转 URL。 */
export async function createOAuthTicket(userId: string): Promise<string> {
  const ticket = randomToken()
  await db.insert(oauthTickets).values({
    id: randomUUID(),
    tokenHash: await sha256Hex(ticket),
    userId,
    expiresAt: new Date(Date.now() + TICKET_TTL_MS),
    consumedAt: null,
    createdAt: new Date(),
  })
  return ticket
}

/** 消费一次性登录票据并返回用户与 tokens。 */
export async function consumeOAuthTicket(
  ticket: string,
  context: RequestContext,
): Promise<{ user: PublicAccount; tokens: AuthTokens }> {
  const tokenHash = await sha256Hex(ticket)
  const [row] = await db
    .select()
    .from(oauthTickets)
    .where(
      and(
        eq(oauthTickets.tokenHash, tokenHash),
        isNull(oauthTickets.consumedAt),
        gt(oauthTickets.expiresAt, new Date()),
      ),
    )
    .limit(1)
  if (!row) throw badRequest('Invalid or expired login ticket', 'OAUTH_STATE_INVALID')

  await db.update(oauthTickets).set({ consumedAt: new Date() }).where(eq(oauthTickets.id, row.id))
  const [user] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1)
  if (!user) throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  if (user.status !== 'active') throw forbidden('Account is disabled', 'ACCOUNT_DISABLED')

  const subject = await accessOrThrow('user', user.id)
  return {
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      createdAt: user.createdAt,
      avatarUrl: user.avatarUrl ?? null,
      emailVerifiedAt: user.emailVerifiedAt ? new Date(user.emailVerifiedAt) : null,
    },
    tokens: await issueTokens(subject, context),
  }
}

/**
 * 第三方登录/注册：按 identity → 已验证邮箱 → 新建账号的顺序归并。
 *
 * @param profile 已验证邮箱的第三方资料
 * @param context 请求上下文，用于签发 refresh token 记录
 * @returns 用户与登录 tokens
 */
export async function resolveOAuthLogin(
  profile: OAuthProfile,
  context: RequestContext,
): Promise<{ user: PublicAccount; tokens: AuthTokens }> {
  const [identity] = await db
    .select()
    .from(oauthIdentities)
    .where(
      and(
        eq(oauthIdentities.provider, profile.provider),
        eq(oauthIdentities.providerUserId, profile.providerUserId),
      ),
    )
    .limit(1)

  let userId: string
  if (identity) {
    userId = identity.userId
  } else {
    const [existing] = await db.select().from(users).where(eq(users.email, profile.email)).limit(1)
    if (existing) {
      // 第三方已验证邮箱所有权：可认领未验证账号；清除其预置密码，防止预占者继续用密码登录。
      if (existing.emailVerifiedAt === null) {
        await db
          .update(users)
          .set({ emailVerifiedAt: new Date(), passwordHash: '' })
          .where(eq(users.id, existing.id))
      }
      userId = existing.id
    } else {
      userId = randomUUID()
      await db.insert(users).values({
        id: userId,
        email: profile.email,
        passwordHash: '',
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        emailVerifiedAt: new Date(),
      })
      await db.insert(userRoles).values({ userId, roleCode: DEFAULT_USER_ROLE })
    }
    await db.insert(oauthIdentities).values({
      id: randomUUID(),
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      userId,
      email: profile.email,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  if (user.status !== 'active') throw forbidden('Account is disabled', 'ACCOUNT_DISABLED')

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId))
  const subject = await accessOrThrow('user', userId)
  return {
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      createdAt: user.createdAt,
      avatarUrl: user.avatarUrl ?? null,
      emailVerifiedAt: user.emailVerifiedAt ? new Date(user.emailVerifiedAt) : null,
    },
    tokens: await issueTokens(subject, context),
  }
}

/**
 * 将第三方身份绑定到已登录用户；身份或该 provider 已被占用时拒绝。
 */
export async function bindOAuthIdentity(
  provider: OAuthProvider,
  profile: OAuthProfile,
  userId: string,
): Promise<void> {
  const [byProviderUser] = await db
    .select()
    .from(oauthIdentities)
    .where(
      and(
        eq(oauthIdentities.provider, provider),
        eq(oauthIdentities.providerUserId, profile.providerUserId),
      ),
    )
    .limit(1)
  if (byProviderUser) throw conflict('OAuth identity is already bound', 'OAUTH_ALREADY_BOUND')

  const [byOwner] = await db
    .select()
    .from(oauthIdentities)
    .where(and(eq(oauthIdentities.provider, provider), eq(oauthIdentities.userId, userId)))
    .limit(1)
  if (byOwner) throw conflict('OAuth provider is already bound', 'OAUTH_ALREADY_BOUND')

  await db.insert(oauthIdentities).values({
    id: randomUUID(),
    provider,
    providerUserId: profile.providerUserId,
    userId,
    email: profile.email,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
}

/** 解绑第三方身份；必须保留至少一种登录方式（密码或另一第三方）。 */
export async function unbindOAuthIdentity(provider: OAuthProvider, userId: string): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!user) throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  const hasPassword = user.passwordHash !== ''

  const identities = await db
    .select({ id: oauthIdentities.id })
    .from(oauthIdentities)
    .where(eq(oauthIdentities.userId, userId))
  if (!hasPassword && identities.length <= 1) {
    throw badRequest('Cannot remove the last login method', 'LAST_LOGIN_METHOD')
  }
  await db
    .delete(oauthIdentities)
    .where(and(eq(oauthIdentities.provider, provider), eq(oauthIdentities.userId, userId)))
}

/** 返回各 provider 的配置与绑定状态。 */
export async function listOAuthProviders(userId?: string) {
  const identities =
    userId === undefined
      ? []
      : await db.select().from(oauthIdentities).where(eq(oauthIdentities.userId, userId))
  return OAUTH_PROVIDERS.map((provider) => ({
    provider,
    configured: isOAuthConfigured(provider),
    connected: identities.some((item) => item.provider === provider),
  }))
}

/**
 * 解析 OAuth 完成后跳转的前端基地址。
 *
 * Hola 登录必须回到 Hola 自身（Web 在线版或桌面 WebView 拦截后的应用内回调页），
 * 不能落到 ucenter 个人中心；ucenter 登录/绑定保持回 ucenter。
 *
 * @param app 落地应用
 * @returns 去掉结尾斜杠的前端基地址
 */
export function oauthLandingBaseUrl(app: OAuthLandingApp = 'ucenter'): string {
  const fallback = app === 'hola' ? 'http://127.0.0.1:5175' : 'http://127.0.0.1:5177'
  const configured = app === 'hola' ? env.HOLA_PUBLIC_URL : env.APP_PUBLIC_URL
  return (configured || fallback).replace(/\/+$/, '')
}

/** OAuth 回调完成后跳转回前端的落地地址（一次性票据放在 fragment）。 */
export function oauthLandingUrl(
  provider: OAuthProvider,
  mode: OAuthMode,
  ticket: string,
  redirect: string,
  app: OAuthLandingApp = 'ucenter',
): string {
  const base = oauthLandingBaseUrl(app)
  const target = safeRedirectTarget(redirect)
  const fragment = new URLSearchParams({ ticket, provider, mode, redirect: target })
  return `${base}/auth/callback#${fragment.toString()}`
}
