/**
 * @name webcli.test.ts
 * @description 自动化测试：hola-webcli 插件工具注册与 daemon 调用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it, vi } from 'vitest'

import {
  apply,
  createWebcliTools,
  resolveDaemonBaseUrl,
  type WebcliPluginContext,
  type WebcliToolDefinition,
} from '@/index.js'

function toolByName(tools: readonly WebcliToolDefinition[], name: string): WebcliToolDefinition {
  const tool = tools.find((item) => item.name === name)
  if (tool === undefined) throw new Error(`missing tool ${name}`)
  return tool
}

describe('hola-webcli', () => {
  it('resolves daemon base URL from override, env or default port', () => {
    expect(resolveDaemonBaseUrl('http://127.0.0.1:9999/')).toBe('http://127.0.0.1:9999')
    const previous = process.env.WEBCLI_DAEMON_URL
    process.env.WEBCLI_DAEMON_URL = 'http://127.0.0.1:18888'
    expect(resolveDaemonBaseUrl()).toBe('http://127.0.0.1:18888')
    if (previous === undefined) delete process.env.WEBCLI_DAEMON_URL
    else process.env.WEBCLI_DAEMON_URL = previous
  })

  it('registers status, command and cli tools', () => {
    const registered: WebcliToolDefinition[] = []
    const ctx: WebcliPluginContext = {
      tools: {
        register(definition: WebcliToolDefinition) {
          registered.push(definition)
          return () => undefined
        },
      },
    }
    apply(ctx)
    expect(registered.map((item) => item.name)).toEqual([
      'webcli_status',
      'webcli_command',
      'webcli_cli',
    ])
  })

  it('webcli_status reports daemon and extension connection', async () => {
    const fetchImpl = vi.fn(async (input: string, init?: RequestInit) => {
      expect(String(input)).toBe('http://127.0.0.1:19825/status')
      expect(new Headers(init?.headers).get('X-OpenCLI')).toBe('1')
      return new Response(
        JSON.stringify({
          ok: true,
          extensionConnected: true,
          extensionVersion: '1.0.20',
          contextId: 'abc12345',
          profiles: [{ contextId: 'abc12345' }],
          port: 19825,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    })
    const tools = createWebcliTools({
      baseUrl: 'http://127.0.0.1:19825',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    const result = await toolByName(tools, 'webcli_status').execute({}, {})
    expect(JSON.parse(result)).toMatchObject({
      ok: true,
      daemonRunning: true,
      extensionConnected: true,
      extensionVersion: '1.0.20',
      contextId: 'abc12345',
    })
  })

  it('webcli_status degrades cleanly when daemon is unreachable', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })
    const tools = createWebcliTools({
      baseUrl: 'http://127.0.0.1:19825',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    const result = await toolByName(tools, 'webcli_status').execute({}, {})
    expect(JSON.parse(result)).toMatchObject({
      ok: false,
      daemonRunning: false,
      extensionConnected: false,
    })
  })

  it('webcli_command forwards action, session and params to /command', async () => {
    const fetchImpl = vi.fn(async (input: string, init?: RequestInit) => {
      expect(String(input)).toBe('http://127.0.0.1:19825/command')
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>
      expect(body).toMatchObject({
        action: 'navigate',
        session: 'work',
        url: 'https://example.com',
        timeout: 120,
      })
      expect(typeof body.id).toBe('string')
      return new Response(JSON.stringify({ ok: true, data: { url: 'https://example.com' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    const tools = createWebcliTools({
      baseUrl: 'http://127.0.0.1:19825',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    const result = await toolByName(tools, 'webcli_command').execute(
      { action: 'navigate', session: 'work', params: { url: 'https://example.com' } },
      {},
    )
    expect(JSON.parse(result)).toMatchObject({
      ok: true,
      data: { url: 'https://example.com' },
    })
  })

  it('webcli_command surfaces daemon business errors', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: 'No browser extension connected to daemon',
            errorCode: 'extension_disconnected',
            errorHint: '请在 Chrome 中启用 WebCli_PRO 扩展',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    )
    const tools = createWebcliTools({
      baseUrl: 'http://127.0.0.1:19825',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await expect(
      toolByName(tools, 'webcli_command').execute({ action: 'exec', params: { code: '1' } }, {}),
    ).rejects.toThrow(/No browser extension connected/)
  })

  it('webcli_cli runs the wpro CLI and returns stdout', async () => {
    const runCli = vi.fn(async (args: readonly string[]) => {
      expect(args).toEqual(['browser', 'state', '--json'])
      return '{"ok":true}\n'
    })
    const tools = createWebcliTools({ runCli })
    const result = await toolByName(tools, 'webcli_cli').execute(
      { args: ['browser', 'state', '--json'] },
      {},
    )
    expect(result).toBe('{"ok":true}\n')
  })
})
