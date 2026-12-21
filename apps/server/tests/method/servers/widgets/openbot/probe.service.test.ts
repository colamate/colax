/**
 * @name probe.service.test.ts
 * @description 自动化测试：wireForKind
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  extractModelIds,
  listingUrl,
  probeEndpoint,
  wireForKind,
} from '../../../../../src/servers/widgets/openbot/providers/probe.service.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('wireForKind', () => {
  it('Anthropic 走原生协议，其余走 OpenAI 兼容协议', () => {
    expect(wireForKind('anthropic')).toBe('anthropic-messages')
    expect(wireForKind('openai')).toBe('openai-completions')
    expect(wireForKind('deepseek')).toBe('openai-completions')
    expect(wireForKind('custom')).toBe('openai-completions')
  })
})

describe('listingUrl', () => {
  it('OpenAI 兼容系直接拼 /models 并去尾斜杠', () => {
    expect(listingUrl('https://api.openai.com/v1///', 'openai-completions')).toBe(
      'https://api.openai.com/v1/models',
    )
  })

  it('Anthropic 系归一化 root 后拼 /v1/models', () => {
    expect(listingUrl('https://api.anthropic.com/v1', 'anthropic-messages')).toBe(
      'https://api.anthropic.com/v1/models?limit=100',
    )
    expect(listingUrl('https://api.anthropic.com/', 'anthropic-messages')).toBe(
      'https://api.anthropic.com/v1/models?limit=100',
    )
  })
})

describe('extractModelIds', () => {
  it('解析标准 data 数组并去重截断', () => {
    expect(
      extractModelIds({ data: [{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: '' }, {}] }),
    ).toEqual(['a', 'b'])
  })

  it('解析网关富 models 映射的键', () => {
    expect(extractModelIds({ models: { 'm-1': { name: 'M' }, skip: 1 } })).toEqual(['m-1'])
  })

  it('脏数据返回空列表而不是抛错', () => {
    expect(extractModelIds(null)).toEqual([])
    expect(extractModelIds({})).toEqual([])
  })
})

describe('probeEndpoint', () => {
  it('非法地址直接返回不可达', async () => {
    const result = await probeEndpoint({
      baseUrl: 'not-a-url',
      apiKey: 'k',
      wire: 'openai-completions',
    })
    expect(result.reachable).toBe(false)
  })

  it('401 提示检查密钥而不是透出状态码细节', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 401 }))
    const result = await probeEndpoint({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'bad',
      wire: 'openai-completions',
    })
    expect(result.reachable).toBe(false)
    expect(result.error).toMatch(/密钥/)
  })

  it('连不通时返回原因且不抛错', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('connect refused')
    })
    const result = await probeEndpoint({
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKey: 'k',
      wire: 'openai-completions',
    })
    expect(result).toMatchObject({ reachable: false, models: [] })
    expect(result.error).toMatch(/无法连接/)
  })

  it('Anthropic 探针走 x-api-key 头', async () => {
    let headers: Record<string, string> = {}
    vi.stubGlobal('fetch', async (url: unknown, init?: { headers?: Record<string, string> }) => {
      headers = init?.headers ?? {}
      expect(String(url)).toContain('/v1/models')
      return new Response(JSON.stringify({ data: [{ id: 'claude-x' }] }), { status: 200 })
    })
    const result = await probeEndpoint({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'sk-ant',
      wire: 'anthropic-messages',
    })
    expect(result).toEqual({ reachable: true, models: ['claude-x'] })
    expect(headers['x-api-key']).toBe('sk-ant')
  })
})
