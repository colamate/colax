/**
 * @name asset-status.test.ts
 * @description 自动化测试：资产状态文案、过渡态轮询与重试判定。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  canRetryMcpStatus,
  isTransitionalStatus,
  mcpStatusInfo,
  skillStatusInfo,
} from '@pages/assets/lib/asset-status'

describe('资产状态映射', () => {
  it('Skill 状态展示中文与色调', () => {
    expect(skillStatusInfo('installed')).toEqual({ label: '已安装', tone: 'success' })
    expect(skillStatusInfo('failed').tone).toBe('destructive')
    expect(skillStatusInfo('disabled').tone).toBe('outline')
  })

  it('MCP 状态展示中文并识别重试与过渡态', () => {
    expect(mcpStatusInfo('connected').label).toBe('已连接')
    expect(mcpStatusInfo('needs_auth').label).toBe('需鉴权')
    expect(mcpStatusInfo('cleanup_failed').tone).toBe('destructive')
    expect(isTransitionalStatus('probing')).toBe(true)
    expect(isTransitionalStatus('connected')).toBe(false)
    expect(canRetryMcpStatus('failed')).toBe(true)
    expect(canRetryMcpStatus('needs_auth')).toBe(true)
    expect(canRetryMcpStatus('connected')).toBe(false)
  })
})
