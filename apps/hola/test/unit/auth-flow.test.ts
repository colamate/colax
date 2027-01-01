/**
 * @name auth-flow.test.ts
 * @description 自动化测试：注册待验证、邮箱验证、OAuth 票据与个人中心状态映射。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ cookie: '', href: 'https://hola.colamuse.com/' }))

vi.mock('@widget/platform', () => ({
  platform: {
    name: 'web',
    deployType: 'web',
    apiBase: 'https://api.colamuse.com',
    cloudApiBase: 'https://api.colamuse.com',
    storageMode: 'cloud',
    authCookieDomain: () => 'colamuse.com',
    openUrl: () => undefined,
  },
}))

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
vi.stubGlobal('window', {
  get location() {
    return { href: state.href }
  },
  history: {
    replaceState: (_data: unknown, _title: string, url: string) => {
      state.href = new URL(url, 'https://hola.colamuse.com').href
    },
  },
})

const { api, readAuth, ApiError } = await import('@widget/api/api')
const { isEmailNotVerified, mergeMeResponse, oauthStartUrl, toAuthState } =
  await import('@widget/api/endpoints/auth')
const {
  clearOAuthTicket,
  parseOAuthRedirect,
  parseOAuthTicket,
  resolveOAuthLandingTarget,
  safeOAuthRedirect,
} = await import('@pages/login/lib/oauth')
const { describe: describeError } = await import('@widget/lib/describe-error')
const { isEmailVerified, oauthBindingOf } =
  await import('@pages/sessions/components/settings/AccountPanel')
const { resolveUcenterBaseUrl, ucenterUrl } = await import('@common/config/ucenter')

const TOKENS = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  tokenType: 'Bearer',
  expiresIn: 900,
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

beforeEach(() => {
  state.cookie = ''
  state.href = 'https://hola.colamuse.com/'
  vi.restoreAllMocks()
})

describe('发送验证码 → 注册闭环', () => {
  it('sendRegisterCode 仅发送验证码，不写入登录态', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      json(
        {
          verification: { email: 'new@colamuse.com', expiresIn: 600, channel: 'code' },
        },
        200,
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await api.sendRegisterCode('new@colamuse.com')
    expect(result.verification).toEqual({
      email: 'new@colamuse.com',
      expiresIn: 600,
      channel: 'code',
    })
    expect(readAuth()).toBeUndefined()
    expect(state.cookie).toBe('')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.colamuse.com/auth/email/code')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      email: 'new@colamuse.com',
    })
  })

  it('register 携带用户名、邮箱、密码与 6 位验证码注册并写入登录态', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      json(
        {
          user: { id: 'u-1', email: 'new@colamuse.com', emailVerifiedAt: '2026-01-01T00:00:00Z' },
          tokens: TOKENS,
        },
        201,
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const auth = await api.register('new@colamuse.com', 'password-123', '新用户', '123456')
    expect(auth.emailVerifiedAt).toBe('2026-01-01T00:00:00Z')
    expect(readAuth()?.accessToken).toBe('access-1')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.colamuse.com/auth/register')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      email: 'new@colamuse.com',
      password: 'password-123',
      displayName: '新用户',
      code: '123456',
    })
  })

  it('未验证登录 403 返回稳定错误码并给出中文提示', () => {
    const error = new ApiError('EMAIL_NOT_VERIFIED', 'Email is not verified', 403)
    expect(isEmailNotVerified(error)).toBe(true)
    expect(isEmailNotVerified(new Error('other'))).toBe(false)
    expect(describeError(error)).toContain('邮箱尚未验证')
  })

  it('verifyEmail 提交 6 位验证码后写入登录态', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      json(
        {
          user: { id: 'u-1', email: 'new@colamuse.com', emailVerifiedAt: '2026-01-01T00:00:00Z' },
          tokens: TOKENS,
        },
        200,
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const auth = await api.verifyEmail('new@colamuse.com', '123456')
    expect(auth.emailVerifiedAt).toBe('2026-01-01T00:00:00Z')
    expect(readAuth()?.accessToken).toBe('access-1')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.colamuse.com/auth/email/verify')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      email: 'new@colamuse.com',
      code: '123456',
    })
  })

  it('resendVerification 调用重发接口并按 204 处理', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    await expect(api.resendVerification('new@colamuse.com')).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.colamuse.com/auth/email/resend')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      email: 'new@colamuse.com',
    })
  })
})

describe('OAuth 与账号状态', () => {
  it('OAuth ticket 兑换写入登录态，providers 返回配置列表', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/auth/oauth/ticket')) {
        return json({ user: { id: 'u-2', email: 'oauth@colamuse.com' }, tokens: TOKENS }, 200)
      }
      return json({ providers: [{ provider: 'google', configured: true, connected: false }] }, 200)
    })
    vi.stubGlobal('fetch', fetchMock)

    const providers = await api.oauthProviders()
    expect(providers).toEqual([{ provider: 'google', configured: true, connected: false }])
    const auth = await api.consumeOAuthTicket('ticket-123')
    expect(auth.userId).toBe('u-2')
    expect(readAuth()?.refreshToken).toBe('refresh-1')
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ ticket: 'ticket-123' })
  })

  it('oauthStartUrl 指向云端登录授权入口并声明 app=hola 落地', () => {
    expect(oauthStartUrl('google', 'login', '/')).toBe(
      'https://api.colamuse.com/auth/oauth/google/start?mode=login&redirect=%2F&app=hola',
    )
    expect(oauthStartUrl('github')).toBe(
      'https://api.colamuse.com/auth/oauth/github/start?mode=login&redirect=%2F&app=hola',
    )
  })

  it('OAuth 回调默认落地 Hola 首页，并校验 redirect 与外链', () => {
    const href = 'https://hola.colamuse.com/auth/callback#ticket=abc&provider=google&redirect=%2F'
    expect(parseOAuthRedirect(href)).toBe('/')
    expect(resolveOAuthLandingTarget(undefined, undefined, parseOAuthRedirect(href))).toBe('/')
    expect(resolveOAuthLandingTarget('https://hola.colamuse.com/workspace', undefined, '/')).toBe(
      'https://hola.colamuse.com/workspace',
    )
    expect(resolveOAuthLandingTarget(undefined, '/?target=1', '/')).toBe('/?target=1')
    expect(resolveOAuthLandingTarget(undefined, undefined, undefined)).toBe('/')
    expect(safeOAuthRedirect('https://evil.example.com/')).toBeUndefined()
    expect(safeOAuthRedirect('//evil.example.com/')).toBeUndefined()
    expect(safeOAuthRedirect('/\\evil')).toBeUndefined()
    expect(parseOAuthRedirect('https://hola.colamuse.com/auth/callback#redirect=%2F%2Fevil')).toBe(
      undefined,
    )
  })

  it('解析并清理 hash/query 中的一次性票据', () => {
    state.href = 'https://hola.colamuse.com/#ticket=abc&provider=google&mode=login&redirect=%2F'
    expect(parseOAuthTicket(state.href)).toEqual({
      ticket: 'abc',
      provider: 'google',
      mode: 'login',
    })
    clearOAuthTicket()
    expect(state.href).toBe('https://hola.colamuse.com/')
    expect(parseOAuthTicket(state.href)).toBeUndefined()

    state.href = 'https://hola.colamuse.com/?ticket=query-ticket'
    expect(parseOAuthTicket(state.href)?.ticket).toBe('query-ticket')
  })

  it('mergeMeResponse 合并 profile/oauth 且保留 user 已有字段', () => {
    const merged = mergeMeResponse({
      user: {
        id: 'u-1',
        email: 'qa@colamuse.com',
        displayName: 'QA',
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
        emailVerifiedAt: '2026-01-02T00:00:00Z',
      },
      profile: {
        displayName: 'QA',
        githubUrl: null,
        country: null,
        workExperience: [],
        education: [],
        bio: null,
      },
      oauth: [{ provider: 'github', connected: true, email: 'qa@github.test', connectedAt: null }],
    })
    expect(merged.user.emailVerifiedAt).toBe('2026-01-02T00:00:00Z')
    expect(isEmailVerified(merged.user)).toBe(true)
    expect(oauthBindingOf(merged.user.oauth, 'github')?.connected).toBe(true)
    expect(oauthBindingOf(merged.user.oauth, 'google')).toBeUndefined()
  })

  it('resolveUcenterBaseUrl 本地 Web 走 5177，生产与桌面走 ucenter 域名', () => {
    expect(resolveUcenterBaseUrl('127.0.0.1', true)).toBe('http://127.0.0.1:5177')
    expect(resolveUcenterBaseUrl('hola.colamuse.com', true)).toBe('https://ucenter.colamuse.com')
    expect(resolveUcenterBaseUrl('localhost', false)).toBe('https://ucenter.colamuse.com')
    expect(resolveUcenterBaseUrl('127.0.0.1', true, 'https://ucenter.test/')).toBe(
      'https://ucenter.test',
    )
    expect(ucenterUrl('https://ucenter.colamuse.com', '/profile')).toBe(
      'https://ucenter.colamuse.com/profile',
    )
  })

  it('新错误码均映射到中文用户文案', () => {
    for (const code of [
      'EMAIL_NOT_VERIFIED',
      'INVALID_VERIFICATION_CODE',
      'VERIFICATION_EXPIRED',
      'VERIFICATION_RATE_LIMITED',
      'OAUTH_PROVIDER_DISABLED',
      'OAUTH_STATE_INVALID',
      'OAUTH_EXCHANGE_FAILED',
      'OAUTH_EMAIL_UNVERIFIED',
      'OAUTH_ALREADY_BOUND',
    ]) {
      expect(describeError(new ApiError(code, 'raw error', 400))).toMatch(/[\u4e00-\u9fa5]/)
    }
  })

  it('toAuthState 落盘可选 emailVerifiedAt', () => {
    const next = toAuthState(
      { id: 'u-1', email: 'qa@colamuse.com', emailVerifiedAt: '2026-01-01T00:00:00Z' },
      TOKENS,
    )
    expect(next.emailVerifiedAt).toBe('2026-01-01T00:00:00Z')
    expect(state.cookie).toContain('Domain=colamuse.com')
  })
})
