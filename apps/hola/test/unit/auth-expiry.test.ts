/**
 * @name auth-expiry.test.ts
 * @description 自动化测试：P0-4 401 登录过期
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * P0-4 登录过期（401）回归
 *
 * 对应 ADR-0004 §5 P0-4、§8 U-05：
 * - access 与 refresh 都失效时，必须清掉本地登录态（Cookie + localStorage），
 *   交给外壳跳登录页；否则界面会停在「已登录」外壳里，所有请求 401；
 * - 错误文案必须是中文，不能把服务端英文 `Invalid or expired access token` 直接抛给用户；
 * - refresh 成功时不能误清登录态。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

interface CookieDocument {
  cookie: string
}

const cookies = new Map<string, string>()
const store = new Map<string, string>()

const fakeDocument: CookieDocument = {
  get cookie() {
    return [...cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
  },
  set cookie(raw: string) {
    const pair = raw.split(';')[0] ?? ''
    const separator = pair.indexOf('=')
    const name = separator === -1 ? pair.trim() : pair.slice(0, separator).trim()
    const value = separator === -1 ? '' : pair.slice(separator + 1)
    const expired = /max-age=0/i.test(raw)
    if (name === '') return
    if (expired || value === '') cookies.delete(name)
    else cookies.set(name, value)
  },
}

const fakeLocalStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value)
  },
  removeItem: (key: string) => {
    store.delete(key)
  },
  clear: () => store.clear(),
}

vi.stubGlobal('document', fakeDocument)
vi.stubGlobal('localStorage', fakeLocalStorage)

const { api, readAuth, writeAuth } = await import('@/widgets/api/api')

const AUTH = {
  email: 'qa@colax.local',
  userId: 'user-1',
  accessToken: 'expired-access',
  refreshToken: 'expired-refresh',
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const EXPIRED = {
  error: { code: 'UNAUTHORIZED', message: 'Invalid or expired access token' },
}

beforeEach(() => {
  cookies.clear()
  store.clear()
  vi.restoreAllMocks()
  writeAuth(AUTH)
})

describe('P0-4 401 登录过期', () => {
  it('access 与 refresh 都失效时清空登录态，并给出中文提示', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/auth/refresh')) return json(EXPIRED, 401)
      return json(EXPIRED, 401)
    })
    vi.stubGlobal('fetch', fetchMock)

    const failure = await api.me().then(
      () => undefined,
      (error: Error) => error,
    )
    expect(failure, '两个令牌都失效时 /me 应该失败').toBeInstanceOf(Error)

    expect(readAuth(), 'refresh 也 401 后必须清空登录态，否则界面会停在已登录外壳').toBeUndefined()

    const message = failure?.message ?? ''
    expect(message, '错误提示应包含中文').toMatch(/[\u4e00-\u9fa5]/)
    expect(message, '不应把服务端英文原文直接展示给用户').not.toContain(
      'Invalid or expired access token',
    )
  })

  it('refresh 成功时保留登录态并换用新 token', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/auth/refresh')) {
        return json(
          {
            tokens: {
              accessToken: 'fresh-access',
              refreshToken: 'fresh-refresh',
              tokenType: 'Bearer',
              expiresIn: 900,
            },
          },
          200,
        )
      }
      if (url.endsWith('/me')) {
        const bearer = new Headers(init?.headers).get('authorization')
        if (bearer === 'Bearer fresh-access') {
          return json({ user: { id: 'user-1', email: AUTH.email } }, 200)
        }
      }
      return json(EXPIRED, 401)
    })
    vi.stubGlobal('fetch', fetchMock)

    const me = await api.me()
    expect(me.user.email).toBe(AUTH.email)
    expect(readAuth()?.accessToken, '刷新成功后应使用新 access token').toBe('fresh-access')
    expect(readAuth()?.refreshToken).toBe('fresh-refresh')
  })

  it('未登录访问受保护接口时同样返回中文提示', async () => {
    cookies.clear()
    store.clear()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(EXPIRED, 401)),
    )

    const failure = await api.listSessions().then(
      () => undefined,
      (error: Error) => error,
    )
    expect(failure?.message ?? '', '未登录时的错误提示应为中文').toMatch(/[\u4e00-\u9fa5]/)
  })
})
