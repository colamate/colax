/**
 * @name auth-cookie-domain.test.ts
 * @description 自动化测试：登录态 Cookie 父域共享与本地回环 host-only 行为。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ hostname: 'hola.colamuse.com', cookie: '' }))

vi.mock('@widget/platform', async () => {
  const { authCookieDomainForHostname } = await import('@widget/platform/web')
  return {
    platform: {
      name: 'web',
      deployType: 'web',
      apiBase: '/colax-api',
      cloudApiBase: '/colax-api',
      storageMode: 'cloud',
      authCookieDomain: () => authCookieDomainForHostname(state.hostname),
      openUrl: () => undefined,
    },
  }
})

const { writeAuth, clearAuth } = await import('@widget/api/lib/auth-session')
const { authCookieDomainForHostname } = await import('@widget/platform/web')

const AUTH = {
  email: 'qa@colamuse.com',
  userId: 'user-1',
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
}

vi.stubGlobal('document', {
  get cookie() {
    return state.cookie
  },
  set cookie(raw: string) {
    state.cookie = raw
  },
})
vi.stubGlobal('localStorage', {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
})

beforeEach(() => {
  state.cookie = ''
  state.hostname = 'hola.colamuse.com'
})

describe('登录态 Cookie 父域共享', () => {
  it('仅 colamuse.com 子域升到父域，供 Hola 与 ucenter 共享登录态', () => {
    expect(authCookieDomainForHostname('hola.colamuse.com')).toBe('colamuse.com')
    expect(authCookieDomainForHostname('ucenter.colamuse.com')).toBe('colamuse.com')
    expect(authCookieDomainForHostname('api.colamuse.com')).toBe('colamuse.com')
  })

  it('本地回环与其它域名保持 host-only', () => {
    expect(authCookieDomainForHostname('127.0.0.1')).toBeUndefined()
    expect(authCookieDomainForHostname('localhost')).toBeUndefined()
    // 裸主域保持原有 host-only 等价行为，不额外升域。
    expect(authCookieDomainForHostname('colamuse.com')).toBe('colamuse.com')
    expect(authCookieDomainForHostname('preview.example.com')).toBe('preview.example.com')
  })

  it('写入与清除 Cookie 均带上父域属性', () => {
    writeAuth(AUTH)
    expect(state.cookie).toContain('colax.auth.v1=')
    expect(state.cookie).toContain('Domain=colamuse.com')

    clearAuth()
    expect(state.cookie).toContain('Max-Age=0')
    expect(state.cookie).toContain('Domain=colamuse.com')
  })

  it('本地回环写入 Cookie 时不带 Domain', () => {
    state.hostname = '127.0.0.1'
    writeAuth(AUTH)
    expect(state.cookie).toContain('colax.auth.v1=')
    expect(state.cookie).not.toContain('Domain=')
  })
})
