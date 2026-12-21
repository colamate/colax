/**
 * @name refresh-token.ts
 * @description Create an opaque, URL-safe refresh token and its storage hash.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash, randomBytes } from 'node:crypto'

/** Create an opaque, URL-safe refresh token and its storage hash. */
export function createRefreshToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url')

  return { token, tokenHash: hashRefreshToken(token) }
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
