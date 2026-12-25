/**
 * @name webcli.test.ts
 * @description 自动化测试：WebCLI 前端 API 路径与桌面桥降级。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const requestMock = vi.fn()

vi.mock('@widget/api/lib/client', () => ({
  request: (...args: unknown[]) => requestMock(...args),
}))

import { webcliApi } from '@widget/api/endpoints/webcli'
import { hasDesktopWebcliBridge } from '@widget/platform/webcli'

beforeEach(() => {
  requestMock.mockReset()
  requestMock.mockResolvedValue({})
})

describe('webcliApi', () => {
  it('calls the status and install-info endpoints', async () => {
    await webcliApi.webcliStatus()
    expect(requestMock).toHaveBeenLastCalledWith('/openbot/webcli/status', { method: 'GET' })

    await webcliApi.webcliInstallInfo()
    expect(requestMock).toHaveBeenLastCalledWith('/openbot/webcli/install-info', {
      method: 'GET',
    })
  })

  it('calls daemon start/stop and install with POST', async () => {
    await webcliApi.webcliStartDaemon()
    expect(requestMock).toHaveBeenLastCalledWith('/openbot/webcli/daemon/start', {
      method: 'POST',
    })

    await webcliApi.webcliStopDaemon()
    expect(requestMock).toHaveBeenLastCalledWith('/openbot/webcli/daemon/stop', {
      method: 'POST',
    })

    await webcliApi.webcliInstall()
    expect(requestMock).toHaveBeenLastCalledWith('/openbot/webcli/install', { method: 'POST' })
  })

  it('forwards command payload as JSON', async () => {
    await webcliApi.webcliCommand({ action: 'exec', session: 'hola', code: 'location.href' })
    expect(requestMock).toHaveBeenLastCalledWith('/openbot/webcli/command', {
      method: 'POST',
      body: JSON.stringify({ action: 'exec', session: 'hola', code: 'location.href' }),
    })
  })
})

describe('desktop webcli bridge', () => {
  it('is unavailable outside the Tauri shell', () => {
    expect(hasDesktopWebcliBridge()).toBe(false)
  })
})
