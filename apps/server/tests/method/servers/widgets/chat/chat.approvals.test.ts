/**
 * @name chat.approvals.test.ts
 * @description 自动化测试：parseApprovalRequest
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  cancelSessionApprovals,
  listPendingApprovals,
  onApprovalEvent,
  parseApprovalRequest,
  requestApproval,
  resolveApproval,
} from '../../../../../src/servers/widgets/chat/chat.approvals.js'

describe('parseApprovalRequest', () => {
  it('兼容多种字段命名并格式化输入', () => {
    expect(
      parseApprovalRequest({
        requestId: 42,
        toolName: 'bash',
        reason: '执行脚本',
        input: { command: 'ls' },
      }),
    ).toEqual({
      requestId: '42',
      toolName: 'bash',
      reason: '执行脚本',
      input: JSON.stringify({ command: 'ls' }, null, 2),
    })
    const nested = parseApprovalRequest({ call: { name: 'write_file' }, arguments: '{}' })
    expect(nested.toolName).toBe('write_file')
    expect(nested.input).toBe('{}')
    expect(nested.requestId).not.toBe('')
    expect(parseApprovalRequest({}).toolName).toBe('工具调用')
  })
})

describe('审批请求生命周期', () => {
  it('登记后出现在待审批列表，用户决定后事件通知并结算', async () => {
    const sessionId = 's-approval-1'
    const events: string[] = []
    const off = onApprovalEvent(sessionId, (event) => {
      events.push(event.type)
      if (event.type === 'approval-resolved') {
        expect(event.decision).toBe('approved')
        expect(event.source).toBe('user')
      }
    })
    const pending = requestApproval(sessionId, {
      requestId: 'r1',
      toolName: 'bash',
      input: '{}',
    })
    const list = listPendingApprovals(sessionId)
    expect(list).toHaveLength(1)
    expect(list[0]?.toolName).toBe('bash')
    expect(resolveApproval(sessionId, list[0]!.id, 'approved')).toBe(true)
    expect(resolveApproval(sessionId, list[0]!.id, 'approved')).toBe(false)
    await expect(pending).resolves.toEqual({ decision: 'approved', source: 'user' })
    expect(events).toEqual(['approval-requested', 'approval-resolved'])
    expect(listPendingApprovals(sessionId)).toHaveLength(0)
    off()
  })

  it('超时后自动拒绝并发出结算事件', async () => {
    const sessionId = 's-approval-timeout'
    const seen: Array<{ type: string; source?: string }> = []
    const off = onApprovalEvent(sessionId, (event) => {
      seen.push(
        event.type === 'approval-resolved'
          ? { type: event.type, source: event.source }
          : { type: event.type },
      )
    })
    const pending = requestApproval(sessionId, { requestId: 'r2', toolName: 'bash' }, 20)
    await expect(pending).resolves.toEqual({ decision: 'rejected', source: 'timeout' })
    expect(seen).toEqual([
      { type: 'approval-requested' },
      { type: 'approval-resolved', source: 'timeout' },
    ])
    off()
  })

  it('回合取消时清理全部未决审批并拒绝', async () => {
    const sessionId = 's-approval-cancel'
    const first = requestApproval(sessionId, { requestId: 'a', toolName: 'one' })
    const second = requestApproval(sessionId, { requestId: 'b', toolName: 'two' })
    expect(listPendingApprovals(sessionId)).toHaveLength(2)
    cancelSessionApprovals(sessionId)
    await expect(first).resolves.toEqual({ decision: 'rejected', source: 'cancelled' })
    await expect(second).resolves.toEqual({ decision: 'rejected', source: 'cancelled' })
    expect(listPendingApprovals(sessionId)).toHaveLength(0)
  })
})
