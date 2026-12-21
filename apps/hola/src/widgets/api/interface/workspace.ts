/**
 * @name workspace.ts
 * @description 右侧栏文件树的一行。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 右侧栏文件树的一行。 */
export interface WorkspaceEntry {
  readonly name: string
  readonly path: string
  readonly kind: 'file' | 'directory' | 'other'
  readonly hidden: boolean
}

/** 一层目录的列举结果。 */
export interface WorkspaceListing {
  readonly root: string
  readonly path: string
  readonly entries: WorkspaceEntry[]
}

export interface WorkspaceSearchMatch {
  readonly path: string
  readonly name: string
  readonly kind: 'file' | 'directory'
  readonly line: number | null
  readonly snippet: string
}

export interface WorkspaceSearchResult {
  readonly query: string
  readonly matches: readonly WorkspaceSearchMatch[]
}

/** 文件预览；二进制或超限时 content 为 null。 */
export interface WorkspaceFile {
  readonly path: string
  readonly name: string
  readonly size: number
  readonly content: string | null
  readonly binary: boolean
  readonly truncated: boolean
}

/** 右侧栏终端执行请求。 */
export interface WorkspaceTerminalInput {
  readonly command: string
  readonly cwd?: string
  readonly timeoutMs?: number
}

/** 右侧栏终端执行结果。 */
export interface WorkspaceTerminalResult {
  readonly command: string
  readonly cwd: string
  readonly stdout: string
  readonly stderr: string
  readonly exitCode: number | null
  readonly timedOut: boolean
  readonly truncated: boolean
  readonly durationMs: number
}
