/**
 * @name cloudflare-worker.test.ts
 * @description Manager Cloudflare Worker 单元测试：同源 API 反代与 API 基地址解析。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import { resolveApiBase } from '@common/config/api'
import managerWorker, { API_PREFIX, isApiPath, resolveApiTarget } from '@root/worker/index'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('resolveApiBase', () => {
  it('uses loopback in local development and same-origin proxy on deployed domains', () => {
    expect(resolveApiBase('127.0.0.1', undefined)).toBe('http://127.0.0.1:3000')
    expect(resolveApiBase('localhost', undefined)).toBe('http://127.0.0.1:3000')
    expect(resolveApiBase('manager.colamuse.com', undefined)).toBe('/colax-api')
    expect(resolveApiBase('manager.colamuse.com', 'https://api.colamuse.com/')).toBe(
      'https://api.colamuse.com',
    )
  })
})

describe('manager Cloudflare worker', () => {
  it('matches only the /colax-api prefix', () => {
    expect(API_PREFIX).toBe('/colax-api')
    expect(isApiPath('/colax-api')).toBe(true)
    expect(isApiPath('/colax-api/manager/auth/login')).toBe(true)
    expect(isApiPath('/colax-apiary')).toBe(false)
    expect(isApiPath('/manager')).toBe(false)
  })

  it('maps /colax-api/* onto the configured API origin', () => {
    expect(
      resolveApiTarget('/colax-api/manager/auth/login', '?next=1', 'https://api.colamuse.com'),
    ).toBe('https://api.colamuse.com/manager/auth/login?next=1')
    expect(resolveApiTarget('/colax-api', '', 'https://api.colamuse.com/')).toBe(
      'https://api.colamuse.com/',
    )
    expect(resolveApiTarget('/manager/me', '', 'https://api.colamuse.com')).toBeUndefined()
    expect(resolveApiTarget('/colax-api/me', '', '')).toBeUndefined()
    expect(
      resolveApiTarget('/colax-api/me', '', 'https://user:pass@api.example.com'),
    ).toBeUndefined()
  })

  it('serves SPA assets and returns API_NOT_CONFIGURED before API_ORIGIN is set', async () => {
    const env = {
      ASSETS: { fetch: async () => new Response('spa', { status: 200 }) },
      API_ORIGIN: '',
    }
    const asset = await managerWorker.fetch(new Request('https://manager.colamuse.com/'), env)
    expect(asset.status).toBe(200)
    expect(await asset.text()).toBe('spa')

    const api = await managerWorker.fetch(
      new Request('https://manager.colamuse.com/colax-api/healthz'),
      env,
    )
    expect(api.status).toBe(503)
    expect(await api.json()).toEqual({
      error: {
        code: 'API_NOT_CONFIGURED',
        message: 'Alpha Admin 云端 Server 尚未配置（Worker 变量 API_ORIGIN）',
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
      calls.push({ url: String(input), method: init?.method ?? 'GET' })
      return new Response(JSON.stringify({ ok: true }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    })

    const response = await managerWorker.fetch(
      new Request('https://manager.colamuse.com/colax-api/manager/auth/login?next=1', {
        method: 'POST',
      }),
      env,
    )
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ ok: true })
    expect(calls).toEqual([
      { url: 'https://api.colamuse.com/manager/auth/login?next=1', method: 'POST' },
    ])

    vi.stubGlobal('fetch', async () => {
      throw new Error('network down')
    })
    const failed = await managerWorker.fetch(
      new Request('https://manager.colamuse.com/colax-api/manager/auth/login'),
      env,
    )
    expect(failed.status).toBe(502)
    expect(await failed.json()).toEqual({
      error: {
        code: 'API_UNAVAILABLE',
        message: '无法连接 Alpha Admin 云端 Server，请稍后重试',
      },
    })
  })
})
