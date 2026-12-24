/**
 * @name cloudflare-worker.test.ts
 * @description Hola Cloudflare Worker 单元测试：同源 API 反代路径映射与错误兜底。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import holaWorker, { API_PREFIX, isApiPath, resolveApiTarget } from '@root/worker/index'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('hola Cloudflare worker', () => {
  it('matches only the /colax-api prefix', () => {
    expect(API_PREFIX).toBe('/colax-api')
    expect(isApiPath('/colax-api')).toBe(true)
    expect(isApiPath('/colax-api/auth/login')).toBe(true)
    expect(isApiPath('/colax-apiary')).toBe(false)
    expect(isApiPath('/sessions')).toBe(false)
  })

  it('maps /colax-api/* onto the configured API origin', () => {
    expect(resolveApiTarget('/colax-api/auth/login', '?next=1', 'https://api.colamuse.com')).toBe(
      'https://api.colamuse.com/auth/login?next=1',
    )
    expect(resolveApiTarget('/colax-api', '', 'https://api.colamuse.com/')).toBe(
      'https://api.colamuse.com/',
    )
    expect(resolveApiTarget('/colax-api/me', '', 'https://example.com/base/')).toBe(
      'https://example.com/base/me',
    )
  })

  it('rejects missing, malformed or credential-bearing origins and non-API paths', () => {
    expect(resolveApiTarget('/colax-api/me', '', '')).toBeUndefined()
    expect(resolveApiTarget('/colax-api/me', '', '   ')).toBeUndefined()
    expect(resolveApiTarget('/colax-api/me', '', 'not a url')).toBeUndefined()
    expect(resolveApiTarget('/colax-api/me', '', 'ftp://api.example.com')).toBeUndefined()
    expect(
      resolveApiTarget('/colax-api/me', '', 'https://user:pass@api.example.com'),
    ).toBeUndefined()
    expect(resolveApiTarget('/sessions', '', 'https://api.colamuse.com')).toBeUndefined()
  })

  it('serves SPA assets and returns API_NOT_CONFIGURED before API_ORIGIN is set', async () => {
    const env = {
      ASSETS: { fetch: async () => new Response('spa', { status: 200 }) },
      API_ORIGIN: '',
    }

    const asset = await holaWorker.fetch(new Request('https://hola.colamuse.com/'), env)
    expect(asset.status).toBe(200)
    expect(await asset.text()).toBe('spa')

    const api = await holaWorker.fetch(
      new Request('https://hola.colamuse.com/colax-api/healthz'),
      env,
    )
    expect(api.status).toBe(503)
    expect(await api.json()).toEqual({
      error: {
        code: 'API_NOT_CONFIGURED',
        message: 'Hola 云端 Server 尚未配置（Worker 变量 API_ORIGIN）',
      },
    })
  })

  it('proxies API requests to the upstream origin and reports upstream failures', async () => {
    const env = {
      ASSETS: { fetch: async () => new Response('spa', { status: 200 }) },
      API_ORIGIN: 'https://api.colamuse.com',
    }
    const calls: Array<{ url: string; method: string | undefined }> = []
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
      })
      return new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    })

    const response = await holaWorker.fetch(
      new Request('https://hola.colamuse.com/colax-api/auth/login?next=1', { method: 'POST' }),
      env,
    )
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ ok: true })
    expect(calls).toEqual([{ url: 'https://api.colamuse.com/auth/login?next=1', method: 'POST' }])

    vi.stubGlobal('fetch', async () => {
      throw new Error('network down')
    })
    const failed = await holaWorker.fetch(
      new Request('https://hola.colamuse.com/colax-api/auth/login'),
      env,
    )
    expect(failed.status).toBe(502)
    expect(await failed.json()).toEqual({
      error: { code: 'API_UNAVAILABLE', message: '无法连接 Hola 云端 Server，请稍后重试' },
    })
  })
})
