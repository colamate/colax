/**
 * @name auth.service.ts
 * @description Server servers/widgets/auth/auth.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, eq, gt, isNull } from 'drizzle-orm'

import { env } from '@common/libs/env.js'
import { db } from '@common/database/client.js'
import { managers, refreshTokens, userRoles, users } from '@common/database/schema.js'
import { conflict, forbidden, unauthorized } from '@common/libs/app-error.js'
import { signAccessToken } from '@common/libs/jwt.js'
import { hashPassword, needsPasswordRehash, verifyPassword } from '@common/libs/password.js'
import { createRefreshToken, hashRefreshToken } from '@common/libs/refresh-token.js'
import type { RequestContext } from '@common/libs/request-context.js'
import { loadSubjectAccess, type SubjectKind } from '@widget/access/access.service.js'
import { consumeVerification } from '@widget/auth/email-verification.service.js'

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

export interface PublicAccount {
  id: string
  email: string
  displayName: string
  status: string
  createdAt: Date
  avatarUrl?: string | null
  emailVerifiedAt: Date | null
}

export interface AccessSubject {
  kind: SubjectKind
  id: string
  roles: string[]
  permissions: string[]
}

const DEFAULT_USER_ROLE = 'user'

/** 为已通过校验的主体签发 access token 并落库一次性 refresh token。 */
export async function issueTokens(
  subject: AccessSubject,
  context: RequestContext,
): Promise<AuthTokens> {
  const accessToken = await signAccessToken({
    sub: subject.id,
    kind: subject.kind,
    roles: subject.roles,
    permissions: subject.permissions,
  })

  const { token, tokenHash } = createRefreshToken()
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000)

  await db.insert(refreshTokens).values({
    id: randomUUID(),
    subjectKind: subject.kind,
    subjectId: subject.id,
    tokenHash,
    expiresAt,
    userAgent: context.userAgent?.slice(0, 255),
    ip: context.ip?.slice(0, 64),
  })

  return {
    accessToken,
    refreshToken: token,
    tokenType: 'Bearer',
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  }
}

/** 校验主体存在且未禁用，并返回其角色与权限。 */
export async function accessOrThrow(kind: SubjectKind, id: string): Promise<AccessSubject> {
  const access = await loadSubjectAccess(kind, id)

  if (access.status === 'missing') {
    throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  }

  if (access.status === 'disabled') {
    throw forbidden('Account is disabled', 'ACCOUNT_DISABLED')
  }

  return { kind, id, roles: access.roles, permissions: access.permissions }
}

export interface RegisterUserInput {
  email: string
  password: string
  displayName?: string
  username?: string
  code?: string
  token?: string
}

/**
 * 校验同一邮箱最新验证码后创建已验证账号并签发登录态；验证码错误时不创建用户。
 *
 * @param input 用户名、邮箱、密码与 6 位验证码（或一次性链接 token）
 * @param context 请求上下文，用于落库 refresh token
 * @returns 已验证用户与登录 tokens
 * @throws 邮箱已存在、验证码错误/过期/超限时抛出 AppError
 */
export async function registerUser(
  input: RegisterUserInput,
  context: RequestContext,
): Promise<{ user: PublicAccount; tokens: AuthTokens }> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1)

  if (existing) {
    throw conflict('Email is already registered', 'EMAIL_TAKEN')
  }

  await consumeVerification(input.email, 'register', input.code, input.token)

  const id = randomUUID()
  const passwordHash = await hashPassword(input.password)
  const displayName =
    input.displayName ?? input.username ?? input.email.split('@')[0] ?? 'Hola user'

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id,
      email: input.email,
      passwordHash,
      displayName,
      emailVerifiedAt: new Date(),
    })

    await tx.insert(userRoles).values({ userId: id, roleCode: DEFAULT_USER_ROLE })
  })

  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)

  if (!row) {
    throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  }

  const subject = await accessOrThrow('user', id)
  return {
    user: toPublicAccount(row),
    tokens: await issueTokens(subject, context),
  }
}

export async function loginUser(
  email: string,
  password: string,
  context: RequestContext,
): Promise<{ user: PublicAccount; tokens: AuthTokens }> {
  const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1)

  if (!row || !(await verifyPassword(row.passwordHash, password))) {
    throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS')
  }

  if (row.status !== 'active') {
    throw forbidden('Account is disabled', 'ACCOUNT_DISABLED')
  }

  // 邮箱未完成校验前不签发任何登录态，防止冒领未确认邮箱。
  if (row.emailVerifiedAt === null) {
    throw forbidden('Email is not verified', 'EMAIL_NOT_VERIFIED')
  }

  const rehashed = needsPasswordRehash(row.passwordHash)
  await db
    .update(users)
    .set({
      lastLoginAt: new Date(),
      ...(rehashed ? { passwordHash: await hashPassword(password) } : {}),
    })
    .where(eq(users.id, row.id))
  const subject = await accessOrThrow('user', row.id)

  return {
    user: toPublicAccount(row),
    tokens: await issueTokens(subject, context),
  }
}

export async function loginManager(
  email: string,
  password: string,
  context: RequestContext,
): Promise<{ manager: PublicAccount; tokens: AuthTokens }> {
  const [row] = await db.select().from(managers).where(eq(managers.email, email)).limit(1)

  if (!row || !(await verifyPassword(row.passwordHash, password))) {
    throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS')
  }

  if (row.status !== 'active') {
    throw forbidden('Account is disabled', 'ACCOUNT_DISABLED')
  }

  const rehashed = needsPasswordRehash(row.passwordHash)
  await db
    .update(managers)
    .set({
      lastLoginAt: new Date(),
      ...(rehashed ? { passwordHash: await hashPassword(password) } : {}),
    })
    .where(eq(managers.id, row.id))
  const subject = await accessOrThrow('manager', row.id)

  return {
    manager: toPublicAccount(row),
    tokens: await issueTokens(subject, context),
  }
}

export async function refreshSession(
  kind: SubjectKind,
  refreshToken: string,
  context: RequestContext,
): Promise<AuthTokens> {
  const tokenHash = hashRefreshToken(refreshToken)
  const now = new Date()

  const [row] = await db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        eq(refreshTokens.subjectKind, kind),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .limit(1)

  if (!row) {
    throw unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN')
  }

  const subject = await accessOrThrow(kind, row.subjectId)

  await db.update(refreshTokens).set({ revokedAt: now }).where(eq(refreshTokens.id, row.id))

  return issueTokens(subject, context)
}

export async function revokeSession(refreshToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(refreshToken)

  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)))
}

export async function getUserAccount(
  id: string,
): Promise<{ user: PublicAccount; roles: string[]; permissions: string[] }> {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)

  if (!row) {
    throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  }

  const access = await loadSubjectAccess('user', id)

  return { user: toPublicAccount(row), roles: access.roles, permissions: access.permissions }
}

export async function getManagerAccount(
  id: string,
): Promise<{ manager: PublicAccount; roles: string[]; permissions: string[] }> {
  const [row] = await db.select().from(managers).where(eq(managers.id, id)).limit(1)

  if (!row) {
    throw unauthorized('Account no longer exists', 'ACCOUNT_MISSING')
  }

  const access = await loadSubjectAccess('manager', id)

  return { manager: toPublicAccount(row), roles: access.roles, permissions: access.permissions }
}

function toPublicAccount(row: {
  id: string
  email: string
  displayName: string
  status: string
  avatarUrl?: string | null
  createdAt: Date
  emailVerifiedAt?: Date | null
}): PublicAccount {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    createdAt: row.createdAt,
    avatarUrl: row.avatarUrl ?? null,
    emailVerifiedAt: row.emailVerifiedAt ? new Date(row.emailVerifiedAt) : null,
  }
}
