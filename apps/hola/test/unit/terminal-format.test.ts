/**
 * @name terminal-format.test.ts
 * @description 自动化测试：终端输出格式
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { terminalExitSummary, terminalOutputText } from '@/pages/sessions/lib/terminal-format'
import type { WorkspaceTerminalResult } from '@/widgets/api/interface/workspace'

function result(overrides: Partial<WorkspaceTerminalResult> = {}): WorkspaceTerminalResult {
  return {
    command: 'pwd',
    cwd: '.',
    stdout: '',
    stderr: '',
    exitCode: 0,
    timedOut: false,
    truncated: false,
    durationMs: 12,
    ...overrides,
  }
}

describe('终端输出格式', () => {
  it('合并 stdout 与 stderr，空输出给出占位', () => {
    expect(terminalOutputText(result({ stdout: 'out', stderr: 'err' }))).toBe('outerr')
    expect(terminalOutputText(result())).toBe('(无输出)')
  })

  it('优先标注超时、截断与非零退出码', () => {
    expect(terminalExitSummary(result({ timedOut: true }))).toBe('超时 · 12 ms')
    expect(terminalExitSummary(result({ truncated: true }))).toBe('输出已截断 · 12 ms')
    expect(terminalExitSummary(result({ exitCode: 0 }))).toBe('完成 · 12 ms')
    expect(terminalExitSummary(result({ exitCode: 3 }))).toBe('退出码 3 · 12 ms')
    expect(terminalExitSummary(result({ exitCode: null }))).toBe('退出码 未知 · 12 ms')
  })
})
