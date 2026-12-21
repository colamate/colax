/**
 * @name harness-status.test.ts
 * @description 自动化测试：describeHarnessStatus
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { HarnessStatus } from '@/widgets/api/interface/harness'
import { describeHarnessStatus } from '@/widgets/lib/harness-status'

function status(overrides: Partial<HarnessStatus> = {}): HarnessStatus {
  return {
    launcher: 'disabled',
    portalUrl: 'http://127.0.0.1:4517',
    portal: { online: false, degraded: true, reason: 'HOST_LAUNCHER_DISABLED' },
    assets: { skills: 1, mcpServers: 2, agents: 0, projects: 0, tasks: 0, resources: 0 },
    capabilities: [],
    degraded: true,
    ...overrides,
  }
}

describe('describeHarnessStatus', () => {
  it('降级时提示仅显示本地资产并透出原因', () => {
    expect(describeHarnessStatus(status())).toContain('仅显示本地资产')
    expect(describeHarnessStatus(status())).toContain('HOST_LAUNCHER_DISABLED')
  })

  it('在线时汇总本地资产总数', () => {
    const online = status({
      degraded: false,
      portal: { online: true, degraded: false },
    })
    expect(describeHarnessStatus(online)).toBe('live 已连接，本地资产共 3 项')
  })
})
