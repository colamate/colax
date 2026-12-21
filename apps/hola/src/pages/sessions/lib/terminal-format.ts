/**
 * @name terminal-format.ts
 * @description 终端输出摘要：合并 stdout/stderr，空输出给出占位说明。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { WorkspaceTerminalResult } from '../../../widgets/api/interface/workspace'

/** 终端输出摘要：合并 stdout/stderr，空输出给出占位说明。 */
export function terminalOutputText(result: WorkspaceTerminalResult): string {
  const combined = `${result.stdout}${result.stderr}`
  return combined === '' ? '(无输出)' : combined
}

/** 终端运行状态标签：区分成功、非零退出、超时与输出截断。 */
export function terminalExitSummary(result: WorkspaceTerminalResult): string {
  if (result.timedOut) return `超时 · ${String(result.durationMs)} ms`
  if (result.truncated) return `输出已截断 · ${String(result.durationMs)} ms`
  if (result.exitCode === 0) return `完成 · ${String(result.durationMs)} ms`
  return `退出码 ${result.exitCode === null ? '未知' : String(result.exitCode)} · ${String(result.durationMs)} ms`
}
