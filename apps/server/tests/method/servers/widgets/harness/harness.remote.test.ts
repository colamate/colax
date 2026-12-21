/**
 * @name harness.remote.test.ts
 * @description 自动化测试：fetchJson
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  fetchJson,
  probeHostHealth,
} from '../../../../../src/servers/widgets/harness/harness.remote.js'
import { listHarnessCapabilities } from '../../../../../src/servers/widgets/harness/harness.capabilities.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchJson', () => {
  it('非 2xx 抛错，由上层降级而不是透出脏数据', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 500 }))
    await expect(fetchJson('http://127.0.0.1:9/api/colax/health', 100)).rejects.toThrow(/HTTP 500/)
  })
})

describe('probeHostHealth', () => {
  it('在线时透出 userId 与告警清单', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            userId: 'u1',
            portalUrl: 'http://127.0.0.1:4517',
            credentialWarnings: [],
          }),
          { status: 200 },
        ),
    )
    const probe = await probeHostHealth('http://127.0.0.1:4517')
    expect(probe.online).toBe(true)
    expect(probe.degraded).toBe(false)
    expect(probe.health?.userId).toBe('u1')
  })

  it('探针失败降级为 degraded，不抛错', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('connect refused')
    })
    const probe = await probeHostHealth('http://127.0.0.1:9')
    expect(probe.online).toBe(false)
    expect(probe.degraded).toBe(true)
    expect(probe.reason).toMatch(/connect refused/)
  })
})

describe('listHarnessCapabilities', () => {
  it('覆盖 P0/P1/P2 的关键缝且状态明确', () => {
    const seams = new Map(listHarnessCapabilities().map((item) => [item.seam, item.status]))
    expect(seams.get('sessionPersistence')).toBe('supported')
    expect(seams.get('sdk')).toBe('supported')
    expect(seams.get('workingDirectory')).toBe('supported')
    expect(seams.get('skills')).toBe('degraded')
    expect(seams.get('mcpManager')).toBe('degraded')
    expect(seams.get('approval')).toBe('supported')
  })
})
