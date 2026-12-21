/**
 * @name approval.test.ts
 * @description 自动化测试：审批展示辅助
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { approvalRemainingSeconds, formatApprovalInput } from '@/pages/sessions/lib/approval'

describe('审批展示辅助', () => {
  it('合法 JSON 输入格式化缩进，普通文本原样展示，空值为 null', () => {
    expect(formatApprovalInput('{"command":"ls"}')).toBe('{\n  "command": "ls"\n}')
    expect(formatApprovalInput('rm -rf tmp')).toBe('rm -rf tmp')
    expect(formatApprovalInput('   ')).toBeNull()
    expect(formatApprovalInput(undefined)).toBeNull()
  })

  it('剩余秒数向上取整且不小于 0', () => {
    expect(approvalRemainingSeconds(10_000, 4_000)).toBe(6)
    expect(approvalRemainingSeconds(10_000, 9_500)).toBe(1)
    expect(approvalRemainingSeconds(10_000, 20_000)).toBe(0)
  })
})
