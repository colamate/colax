/**
 * @name cloudflare.test.ts
 * @description 官网 Cloudflare Worker 单元测试：www 归一重定向与静态资源透传。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import websiteWorker, { CANONICAL_HOST, WWW_HOST, canonicalRedirect } from '@root/worker/index'

describe('website Cloudflare worker', () => {
  it('redirects www to the canonical apex domain with path and query preserved', () => {
    expect(CANONICAL_HOST).toBe('colamuse.com')
    expect(WWW_HOST).toBe('www.colamuse.com')
    expect(canonicalRedirect(new URL('https://www.colamuse.com/pricing?from=nav'))).toBe(
      'https://colamuse.com/pricing?from=nav',
    )
    expect(canonicalRedirect(new URL('https://www.colamuse.com/'))).toBe('https://colamuse.com/')
  })

  it('leaves apex and preview hostnames untouched', () => {
    expect(canonicalRedirect(new URL('https://colamuse.com/'))).toBeUndefined()
    expect(canonicalRedirect(new URL('https://colax-website.example.workers.dev/'))).toBeUndefined()
  })

  it('returns a 308 for www requests and forwards other hosts to ASSETS', async () => {
    let assetCalls = 0
    const env = {
      ASSETS: {
        fetch: async () => {
          assetCalls += 1
          return new Response('asset', { status: 200 })
        },
      },
    }

    const redirect = await websiteWorker.fetch(
      new Request('https://www.colamuse.com/docs?q=1'),
      env,
    )
    expect(redirect.status).toBe(308)
    expect(redirect.headers.get('location')).toBe('https://colamuse.com/docs?q=1')
    expect(assetCalls).toBe(0)

    const apex = await websiteWorker.fetch(new Request('https://colamuse.com/'), env)
    expect(apex.status).toBe(200)
    expect(await apex.text()).toBe('asset')
    expect(assetCalls).toBe(1)
  })
})
