/**
 * @name worker.test.ts
 * @description Hub Worker 同源反代路径解析、错误处理与静态资源回退单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import worker, { API_PREFIX, isApiPath, resolveApiTarget } from '@root/worker/index'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isApiPath', () => {
  it('仅命中 /colax-api 及其子路径', () => {
    expect(API_PREFIX).toBe('/colax-api')
    expect(isApiPath('/colax-api')).toBe(true)
    expect(isApiPath('/colax-api/hub/assets')).toBe(true)
    expect(isApiPath('/colax-api-other')).toBe(false)
    expect(isApiPath('/requirements')).toBe(false)
  })
})

describe('resolveApiTarget', () => {
  it('正确拼接路径、查询串与上游基路径', () => {
    expect(
      resolveApiTarget('/colax-api/hub/assets', '?kind=skill', 'https://api.colamuse.com/'),
    ).toBe('https://api.colamuse.com/hub/assets?kind=skill')
    expect(resolveApiTarget('/colax-api/me', '', 'https://api.colamuse.com/base/')).toBe(
      'https://api.colamuse.com/base/me',
    )
    expect(resolveApiTarget('/colax-api', '?x=2', 'https://api.colamuse.com')).toBe(
      'https://api.colamuse.com/?x=2',
    )
  })

  it('拒绝非 API 路径、缺失或非 http(s) 上游与带凭据的上游', () => {
    expect(resolveApiTarget('/reviews', '', 'https://api.colamuse.com')).toBeUndefined()
    expect(resolveApiTarget('/colax-api/hub/assets', '', undefined)).toBeUndefined()
    expect(resolveApiTarget('/colax-api/hub/assets', '', 'not a url')).toBeUndefined()
    expect(resolveApiTarget('/colax-api/hub/assets', '', 'ftp://api.colamuse.com')).toBeUndefined()
    expect(
      resolveApiTarget('/colax-api/hub/assets', '', 'https://u:p@api.colamuse.com'),
    ).toBeUndefined()
  })
})

describe('worker.fetch', () => {
  const assets = { fetch: vi.fn(async () => new Response('spa')) }

  it('非 API 请求落到静态资源', async () => {
    const request = new Request('https://hub.colamuse.com/requirements')
    const response = await worker.fetch(request, {
      ASSETS: assets,
      API_ORIGIN: 'https://api.colamuse.com',
    })
    expect(await response.text()).toBe('spa')
    expect(assets.fetch).toHaveBeenCalledWith(request)
  })

  it('API 请求按目标地址反代并保留状态与响应头', async () => {
    const upstreamFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', upstreamFetch)
    const request = new Request('https://hub.colamuse.com/colax-api/hub/assets', {
      headers: { authorization: 'Bearer manager-token', host: 'hub.colamuse.com' },
    })
    const response = await worker.fetch(request, {
      ASSETS: assets,
      API_ORIGIN: 'https://api.colamuse.com',
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ items: [] })
    const [target, init] = upstreamFetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(target).toBe('https://api.colamuse.com/hub/assets')
    expect((init.headers as Headers).get('authorization')).toBe('Bearer manager-token')
    expect((init.headers as Headers).has('host')).toBe(false)
  })

  it('未配置 API_ORIGIN 时返回 503 API_NOT_CONFIGURED 与 Hub 中文提示', async () => {
    const response = await worker.fetch(
      new Request('https://hub.colamuse.com/colax-api/hub/assets'),
      {
        ASSETS: assets,
      },
    )
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({
      error: { code: 'API_NOT_CONFIGURED', message: expect.stringContaining('Hub') },
    })
  })

  it('上游连接失败返回 502 API_UNAVAILABLE', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('network down'))),
    )
    const response = await worker.fetch(
      new Request('https://hub.colamuse.com/colax-api/hub/assets'),
      {
        ASSETS: assets,
        API_ORIGIN: 'https://api.colamuse.com',
      },
    )
    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({ error: { code: 'API_UNAVAILABLE' } })
  })
})

describe('wrangler 静态资源与深链接配置', () => {
  it('启用 SPA 回退并绑定 Hub 域名与同源反代', () => {
    const raw = readFileSync(resolve(import.meta.dirname, '../../wrangler.jsonc'), 'utf8')
    // wrangler.jsonc 允许尾逗号，去掉后再按 JSON 解析。
    const config = JSON.parse(raw.replace(/,\s*([}\]])/g, '$1')) as {
      name?: string
      main?: string
      vars?: { API_ORIGIN?: string }
      assets?: { not_found_handling?: string; run_worker_first?: string[] }
      routes?: Array<{ pattern: string; custom_domain: boolean }>
    }
    expect(config.name).toBe('colax-hub')
    expect(config.main).toBe('worker/index.ts')
    expect(config.vars?.API_ORIGIN).toBe('https://api.colamuse.com')
    expect(config.assets?.not_found_handling).toBe('single-page-application')
    expect(config.assets?.run_worker_first).toEqual(['/colax-api/*'])
    expect(config.routes).toEqual([{ pattern: 'hub.colamuse.com', custom_domain: true }])
  })
})
