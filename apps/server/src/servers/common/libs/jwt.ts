/**
 * @name jwt.ts
 * @description Server servers/common/libs/jwt.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { jwtVerify, SignJWT } from 'jose'

import { env } from '@common/libs/env.js'
import { unauthorized } from '@common/libs/app-error.js'

export type SubjectKind = 'user' | 'manager'

export interface AccessClaims {
  sub: string
  kind: SubjectKind
  roles: string[]
  permissions: string[]
}

const secret = new TextEncoder().encode(env.JWT_SECRET)

export async function signAccessToken(claims: AccessClaims): Promise<string> {
  return new SignJWT({
    kind: claims.kind,
    roles: claims.roles,
    permissions: claims.permissions,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(claims.sub)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(claims.kind)
    .setIssuedAt()
    .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secret)
}

export async function verifyAccessToken(
  token: string,
  expectedKind: SubjectKind,
): Promise<AccessClaims> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: env.JWT_ISSUER,
      audience: expectedKind,
    })

    if (
      typeof payload.sub !== 'string' ||
      payload.kind !== expectedKind ||
      !Array.isArray(payload.roles) ||
      !Array.isArray(payload.permissions)
    ) {
      throw unauthorized('Malformed access token', 'INVALID_TOKEN')
    }

    return {
      sub: payload.sub,
      kind: expectedKind,
      roles: payload.roles.filter((role): role is string => typeof role === 'string'),
      permissions: payload.permissions.filter(
        (permission): permission is string => typeof permission === 'string',
      ),
    }
  } catch {
    throw unauthorized('Invalid or expired access token', 'INVALID_TOKEN')
  }
}
