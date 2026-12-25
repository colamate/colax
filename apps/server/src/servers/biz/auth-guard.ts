/**
 * @name auth-guard.ts
 * @description Server servers/biz/auth-guard.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'

import { AppError, forbidden, unauthorized } from '@common/libs/app-error.js'
import { db, isSqliteStorage, sqliteRun } from '@common/database/client.js'
import { userRoles, users } from '@common/database/schema.js'
import { env } from '@common/libs/env.js'
import { verifyAccessToken, type AccessClaims, type SubjectKind } from '@common/libs/jwt.js'
import { loadSubjectAccess } from '@widget/access/access.service.js'

interface CloudAccount {
  id: string
  email: string
  displayName?: string
  status?: string
}

const cloudAccountCache = new Map<string, { account: CloudAccount; expiresAt: number }>()
const CLOUD_ACCOUNT_TTL_MS = 60_000

/**
 * 本地版本只接受云端签发并仍有效的 access token：向云端 `/me` 校验，
 * 并把云端账号映射为本地 SQLite 的用户行以满足 owner_id 外键与隔离。
 */
async function authenticateCloudUser(request: FastifyRequest, token: string): Promise<void> {
  const base = env.CLOUD_API_BASE.replace(/\/+$/, '')
  if (base === '') {
    throw new AppError(
      503,
      'CLOUD_AUTH_REQUIRED',
      '本地版本需要先配置云端服务器地址才能登录和校验身份',
    )
  }

  const cached = cloudAccountCache.get(token)
  let account: CloudAccount
  if (cached !== undefined && cached.expiresAt > Date.now()) {
    account = cached.account
  } else {
    let response: Response
    try {
      response = await fetch(`${base}/me`, {
        headers: { accept: 'application/json', authorization: `Bearer ${token}` },
      })
    } catch {
      throw new AppError(
        503,
        'CLOUD_AUTH_UNAVAILABLE',
        '暂时无法连接云端认证服务，请检查网络或云端服务器地址',
      )
    }
    if (response.status === 401) {
      throw unauthorized('登录已过期，请重新登录', 'INVALID_TOKEN')
    }
    if (!response.ok) {
      throw new AppError(
        503,
        'CLOUD_AUTH_UNAVAILABLE',
        `云端认证服务返回异常状态（HTTP ${response.status}）`,
      )
    }
    const body = (await response.json()) as { user?: Partial<CloudAccount> }
    if (
      typeof body.user?.id !== 'string' ||
      typeof body.user.email !== 'string' ||
      body.user.id === ''
    ) {
      throw unauthorized('云端账号响应格式无效', 'INVALID_TOKEN')
    }
    account = {
      id: body.user.id,
      email: body.user.email,
      ...(typeof body.user.displayName === 'string' ? { displayName: body.user.displayName } : {}),
      ...(typeof body.user.status === 'string' ? { status: body.user.status } : {}),
    }
    cloudAccountCache.set(token, { account, expiresAt: Date.now() + CLOUD_ACCOUNT_TTL_MS })
  }

  if (account.status === 'disabled') {
    throw forbidden('账号已被禁用', 'ACCOUNT_DISABLED')
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, account.id))
    .limit(1)

  if (existing === undefined) {
    await db.insert(users).values({
      id: account.id,
      email: account.email,
      // 本地库不保存密码；登录凭据只存在云端。
      passwordHash: '',
      displayName: account.displayName ?? account.email.split('@')[0] ?? 'Hola user',
    })
    if (isSqliteStorage) {
      sqliteRun(`INSERT OR IGNORE INTO core_user_roles (user_id, role_code) VALUES (?, ?)`, [
        account.id,
        'user',
      ])
    } else {
      await db
        .insert(userRoles)
        .values({ userId: account.id, roleCode: 'user' })
        .onDuplicateKeyUpdate({ set: { roleCode: 'user' } })
    }
  }

  const access = await loadSubjectAccess('user', account.id)
  if (access.status === 'disabled') {
    throw forbidden('账号已被禁用', 'ACCOUNT_DISABLED')
  }
  request.auth = {
    sub: account.id,
    kind: 'user',
    roles: access.roles,
    permissions: access.permissions,
  }
}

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

  const token = header.slice('Bearer '.length)
  if (kind === 'user' && isSqliteStorage) {
    try {
      await authenticateCloudUser(request, token)
    } catch (error) {
      if (error instanceof AppError) {
        reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } })
        return
      }
      reply.code(401).send({
        error: { code: 'INVALID_TOKEN', message: 'Invalid or expired access token' },
      })
    }
    return
  }

  try {
    const claims = await verifyAccessToken(token, kind)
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
