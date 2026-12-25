/**
 * @name webcli.service.test.ts
 * @description 自动化测试：WebCli_PRO 桥接服务（状态归一化、命令转发、扩展安装）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  buildWebcliCommandBody,
  getWebcliInstallInfo,
  getWebcliStatus,
  installWebcliExtension,
  normalizeDaemonStatus,
  resolveWebcliRoot,
  sendWebcliCommand,
  stopWebcliDaemon,
} from '@widget/webcli/webcli.service.js'

interface FakeDaemon {
  baseUrl: string
  requests: Array<{
    method: string
    url: string
    headers: IncomingMessage['headers']
    body: string
  }>
  close(): Promise<void>
}

async function startFakeDaemon(): Promise<FakeDaemon> {
  const requests: FakeDaemon['requests'] = []
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    let body = ''
    request.on('data', (chunk) => {
      body += String(chunk)
    })
    request.on('end', () => {
      requests.push({
        method: request.method ?? 'GET',
        url: request.url ?? '/',
        headers: request.headers,
        body,
      })
      const url = request.url ?? '/'
      if (url === '/ping') {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ ok: true, product: 'webcli-pro' }))
        return
      }
      if (url === '/status') {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(
          JSON.stringify({
            ok: true,
            daemonVersion: '1.0.0',
            extensionConnected: true,
            extensionVersion: '1.0.20',
            contextId: 'ctx12345',
            profiles: [{ contextId: 'ctx12345', extensionVersion: '1.0.20', lastSeenAt: 123 }],
            port: 19825,
          }),
        )
        return
      }
      if (url === '/command') {
        const parsed = JSON.parse(body) as { action?: string; session?: string }
        if (parsed.action === 'fail') {
          response.writeHead(200, { 'content-type': 'application/json' })
          response.end(
            JSON.stringify({
              ok: false,
              error: 'No browser extension connected to daemon',
              errorCode: 'extension_disconnected',
              errorHint: '请启用扩展',
            }),
          )
          return
        }
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(
          JSON.stringify({
            ok: true,
            data: { action: parsed.action, session: parsed.session },
            page: 'PAGE1',
          }),
        )
        return
      }
      if (url === '/shutdown') {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ ok: true, message: 'Shutting down' }))
        return
      }
      response.writeHead(404, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ ok: false, error: 'Not found' }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('fake daemon did not bind')
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
      }),
  }
}

let daemon: FakeDaemon
let tempRoot: string

beforeAll(async () => {
  daemon = await startFakeDaemon()
  tempRoot = await mkdtemp(join(tmpdir(), 'hola-webcli-test-'))
  const extensionDir = join(tempRoot, 'extension')
  await mkdir(join(extensionDir, 'dist'), { recursive: true })
  await writeFile(
    join(extensionDir, 'manifest.json'),
    JSON.stringify({ manifest_version: 3, name: 'WebCli_PRO', version: '1.0.20' }),
  )
  await writeFile(join(extensionDir, 'dist', 'background.js'), '// background')
})

afterAll(async () => {
  await daemon.close()
  await rm(tempRoot, { recursive: true, force: true })
})

describe('webcli.service', () => {
  it('normalizes daemon status payload', () => {
    const status = normalizeDaemonStatus(
      {
        daemonVersion: '1.0.0',
        extensionConnected: true,
        extensionVersion: '1.0.20',
        contextId: 'ctx12345',
        profiles: [{ contextId: 'ctx12345', extensionVersion: '1.0.20', lastSeenAt: 123 }],
      },
      true,
    )
    expect(status).toMatchObject({
      enabled: true,
      daemonRunning: true,
      extensionConnected: true,
      extensionVersion: '1.0.20',
      contextId: 'ctx12345',
      daemonVersion: '1.0.0',
    })
    expect(status.profiles).toEqual([
      { contextId: 'ctx12345', extensionVersion: '1.0.20', lastSeenAt: 123 },
    ])
  })

  it('builds command body with defaults and preserves action fields', () => {
    const body = buildWebcliCommandBody({
      action: 'navigate',
      url: 'https://example.com',
      timeout: 30,
    })
    expect(body).toMatchObject({
      action: 'navigate',
      session: 'hola',
      url: 'https://example.com',
      timeout: 30,
    })
    expect(typeof body.id).toBe('string')
    expect(String(body.id)).toMatch(/^hola_/)
  })

  it('reads daemon status and reports extension connection', async () => {
    const status = await getWebcliStatus({ enabled: true, baseUrl: daemon.baseUrl })
    expect(status).toMatchObject({
      enabled: true,
      daemonRunning: true,
      extensionConnected: true,
      extensionVersion: '1.0.20',
      contextId: 'ctx12345',
    })
    const statusRequest = daemon.requests.find((item) => item.url === '/status')
    expect(statusRequest?.headers['x-opencli']).toBe('1')
  })

  it('reports daemon not running when the port is unreachable', async () => {
    const status = await getWebcliStatus({ enabled: true, baseUrl: 'http://127.0.0.1:1' })
    expect(status).toMatchObject({
      enabled: true,
      daemonRunning: false,
      extensionConnected: false,
    })
  })

  it('forwards commands and maps daemon business errors', async () => {
    const result = await sendWebcliCommand(
      { action: 'exec', session: 'work', code: 'document.title' },
      { enabled: true, baseUrl: daemon.baseUrl },
    )
    expect(result).toEqual({
      ok: true,
      data: { action: 'exec', session: 'work' },
      page: 'PAGE1',
    })
    const commandRequest = daemon.requests.find((item) => item.url === '/command')
    expect(commandRequest?.headers['x-opencli']).toBe('1')
    expect(JSON.parse(commandRequest?.body ?? '{}')).toMatchObject({
      action: 'exec',
      session: 'work',
      code: 'document.title',
    })

    await expect(
      sendWebcliCommand({ action: 'fail' }, { enabled: true, baseUrl: daemon.baseUrl }),
    ).rejects.toMatchObject({
      code: 'extension_disconnected',
      message: expect.stringContaining('请启用扩展'),
    })
  })

  it('stops the daemon via /shutdown', async () => {
    await stopWebcliDaemon({ enabled: true, baseUrl: daemon.baseUrl })
    expect(daemon.requests.some((item) => item.url === '/shutdown')).toBe(true)
  })

  it('resolves install info and copies the extension to a stable directory', async () => {
    const installDir = join(tempRoot, 'installed', 'extension')
    const info = getWebcliInstallInfo({ enabled: true, root: tempRoot, installDir })
    expect(info).toMatchObject({
      enabled: true,
      extensionVersion: '1.0.20',
      sourceExists: true,
      installed: false,
      chromeExtensionsUrl: 'chrome://extensions',
    })
    expect(info.steps.length).toBeGreaterThan(2)

    const installed = await installWebcliExtension({
      enabled: true,
      root: tempRoot,
      installDir,
    })
    expect(installed.installed).toBe(true)
    const manifest = JSON.parse(await readFile(join(installDir, 'manifest.json'), 'utf8')) as {
      version: string
    }
    expect(manifest.version).toBe('1.0.20')
    expect(await readFile(join(installDir, 'dist', 'background.js'), 'utf8')).toBe('// background')
  })

  it('rejects install when the extension source is missing', async () => {
    await expect(
      installWebcliExtension({
        enabled: true,
        root: join(tempRoot, 'missing'),
        installDir: join(tempRoot, 'missing-install'),
      }),
    ).rejects.toMatchObject({ code: 'WEBCLI_EXTENSION_MISSING' })
  })

  it('honors explicit root override', () => {
    expect(resolveWebcliRoot(tempRoot)).toBe(tempRoot)
  })
})
