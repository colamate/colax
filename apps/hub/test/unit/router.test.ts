/**
 * @name router.test.ts
 * @description Hub 路由解析、登录落地白名单与用户/管理员令牌隔离单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AUTH_COOKIE_NAME, MANAGER_TOKEN_STORAGE_KEY } from '@common/config/session'
import {
  decodeUserSession,
  readManagerSession,
  readUserSession,
  writeManagerSession,
} from '@widget/api/api'
import {
  isAllowedTargetHost,
  parseRoute,
  resolveLoginTarget,
  safeRedirectTarget,
} from '@widget/lib/router'

vi.stubGlobal('location', { hostname: 'hub.colamuse.com' })

const store = new Map<string, string>()
let cookieJar = ''

vi.stubGlobal('document', {
  get cookie() {
    return cookieJar
  },
  set cookie(value: string) {
    cookieJar = value
  },
})
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
})

beforeEach(() => {
  store.clear()
  cookieJar = ''
})

describe('路由解析', () => {
  it('覆盖 Hub 所有前端页面', () => {
    expect(parseRoute('/')).toEqual({ name: 'catalog' })
    expect(parseRoute('/assets/asset-1')).toEqual({ name: 'asset', id: 'asset-1' })
    expect(parseRoute('/me')).toEqual({ name: 'me' })
    expect(parseRoute('/me/assets/new')).toEqual({ name: 'asset-new' })
    expect(parseRoute('/me/assets/asset-1/edit')).toEqual({ name: 'asset-edit', id: 'asset-1' })
    expect(parseRoute('/reviews')).toEqual({ name: 'reviews' })
    expect(parseRoute('/reviews/asset-1')).toEqual({ name: 'reviews', assetId: 'asset-1' })
    expect(parseRoute('/requirements')).toEqual({ name: 'requirements' })
    expect(parseRoute('/requirements/req-1')).toEqual({ name: 'requirement', id: 'req-1' })
    expect(parseRoute('/unknown')).toEqual({ name: 'not-found' })
  })
})

describe('登录落地白名单', () => {
  it('接受站内路径、colamuse 子域与本机地址', () => {
    expect(safeRedirectTarget('/requirements?status=open')).toBe('/requirements?status=open')
    expect(resolveLoginTarget('/me')).toBe('/me')
    expect(resolveLoginTarget('https://ucenter.colamuse.com/profile')).toBe(
      'https://ucenter.colamuse.com/profile',
    )
    expect(resolveLoginTarget('http://127.0.0.1:5177/profile')).toBe(
      'http://127.0.0.1:5177/profile',
    )
    expect(isAllowedTargetHost('hub.colamuse.com', 'hub.colamuse.com')).toBe(true)
  })

  it('拒绝外链、协议相对 URL 与危险协议', () => {
    expect(safeRedirectTarget('https://evil.example.com', '/')).toBe('/')
    expect(safeRedirectTarget('//evil.example.com/x', '/')).toBe('/')
    expect(safeRedirectTarget('/\\evil.com', '/')).toBe('/')
    expect(resolveLoginTarget('https://evil.example.com/')).toBe('/')
    expect(resolveLoginTarget('javascript:alert(1)')).toBe('/')
    expect(resolveLoginTarget('https://hub.colamuse.com.evil.com/')).toBe('/')
  })
})

describe('用户 Cookie 与管理令牌隔离', () => {
  const user = {
    email: 'demo@example.com',
    userId: 'usr_1',
    accessToken: 'user-token',
    refreshToken: 'refresh-token',
  }

  it('解析 JSON 与 URI 编码的用户 Cookie，损坏时返回 undefined', () => {
    expect(decodeUserSession(JSON.stringify(user))).toEqual(user)
    expect(decodeUserSession(encodeURIComponent(JSON.stringify(user)))).toEqual(user)
    expect(decodeUserSession('')).toBeUndefined()
    expect(decodeUserSession('{bad')).toBeUndefined()
  })

  it('用户 Cookie 是唯一事实源，不从 localStorage 兜底', () => {
    store.set('colax.ucenter.session.v1', JSON.stringify(user))
    expect(readUserSession()).toBeUndefined()
    cookieJar = `${AUTH_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(user))}`
    expect(readUserSession()).toEqual(user)
  })

  it('管理员 JWT 独立存储，用户 Cookie 不会被当作管理员会话', () => {
    expect(readManagerSession()).toBeUndefined()
    cookieJar = `${AUTH_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(user))}`
    expect(readManagerSession()).toBeUndefined()
    writeManagerSession({ accessToken: 'manager-jwt', email: 'admin@example.com' })
    expect(readManagerSession()).toEqual({ accessToken: 'manager-jwt', email: 'admin@example.com' })
    expect(store.get(MANAGER_TOKEN_STORAGE_KEY)).toContain('manager-jwt')
  })
})
