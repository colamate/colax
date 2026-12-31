/**
 * @name session.test.ts
 * @description 登录态 Cookie 编解码、共享父域与响应体转换的单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  authCookieDomain,
  buildAuthCookie,
  buildClearAuthCookies,
  decodeAuthSession,
  encodeAuthSession,
  sessionFromAuthResult,
  type AuthSession,
} from '@widget/api/api'
import { AUTH_COOKIE_NAME, AUTH_COOKIE_MAX_AGE_SECONDS } from '@common/config/session'

const session: AuthSession = {
  email: 'user@example.com',
  userId: 'usr_1',
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
}

describe('Cookie 编解码', () => {
  it('编码后为 URI 安全的字符串且可无损解码', () => {
    const encoded = encodeAuthSession(session)
    expect(encoded).not.toContain('@')
    expect(decodeAuthSession(encoded)).toEqual(session)
    expect(decodeAuthSession(JSON.stringify(session))).toEqual(session)
  })

  it('损坏、缺失或字段不全时返回 undefined', () => {
    expect(decodeAuthSession(undefined)).toBeUndefined()
    expect(decodeAuthSession('')).toBeUndefined()
    expect(decodeAuthSession('%E0%A4%A')).toBeUndefined()
    expect(decodeAuthSession(JSON.stringify({ email: 'a@b.com' }))).toBeUndefined()
  })
})

describe('Cookie Domain 与清理', () => {
  it('仅 colamuse.com 子域写父域，本地回环保持 host-only', () => {
    expect(authCookieDomain('ucenter.colamuse.com')).toBe('colamuse.com')
    expect(authCookieDomain('colamuse.com')).toBe('colamuse.com')
    expect(authCookieDomain('hola.colamuse.com')).toBe('colamuse.com')
    expect(authCookieDomain('127.0.0.1')).toBeUndefined()
    expect(authCookieDomain('localhost')).toBeUndefined()
    expect(authCookieDomain('evilcolamuse.com')).toBeUndefined()
  })

  it('写入串包含 SameSite=Lax 与有效期，部署域名附加 Domain', () => {
    const local = buildAuthCookie(session, '127.0.0.1')
    expect(
      local.startsWith(
        `${AUTH_COOKIE_NAME}=${encodeAuthSession(session)}; Path=/; SameSite=Lax; Max-Age=${AUTH_COOKIE_MAX_AGE_SECONDS}`,
      ),
    ).toBe(true)
    expect(local).not.toContain('Domain=')
    const cloud = buildAuthCookie(session, 'ucenter.colamuse.com')
    expect(cloud).toContain('; Domain=colamuse.com')
  })

  it('清理串覆盖父域与当前主机', () => {
    expect(buildClearAuthCookies('127.0.0.1')).toEqual([
      `${AUTH_COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0`,
    ])
    expect(buildClearAuthCookies('ucenter.colamuse.com')).toHaveLength(2)
    expect(buildClearAuthCookies('ucenter.colamuse.com')[1]).toContain('Domain=colamuse.com')
  })
})

describe('登录响应转换', () => {
  it('从 user 与 tokens 提取共享登录态字段', () => {
    expect(
      sessionFromAuthResult({
        user: { id: 'usr_1', email: 'user@example.com' },
        tokens: { accessToken: 'a', refreshToken: 'r' },
      }),
    ).toEqual({
      email: 'user@example.com',
      userId: 'usr_1',
      accessToken: 'a',
      refreshToken: 'r',
    })
  })
})
