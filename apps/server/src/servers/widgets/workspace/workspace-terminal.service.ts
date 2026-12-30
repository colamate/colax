/**
 * @name workspace-terminal.service.ts
 * @description 终端命令执行结果，输出总量超过上限时 truncated 为 true。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { exec } from 'node:child_process'
import { realpath, stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'

import { badRequest, forbidden, notFound } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'

/** 云端 D1 没有持久磁盘，工作区文件与终端能力明确降级为 400。 */
function assertLocalWorkspaceFs(): void {
  if (env.STORAGE_DRIVER === 'd1') {
    throw badRequest(
      '云端会话暂不支持浏览或修改工作区文件、执行终端命令，请使用桌面端或本地模式',
      'WORKSPACE_CLOUD_UNSUPPORTED',
    )
  }
}

/** 终端命令执行结果，输出总量超过上限时 truncated 为 true。 */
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

export interface WorkspaceTerminalInput {
  readonly command: string
  readonly cwd?: string
  readonly timeoutMs?: number
}

const MAX_OUTPUT_CHARS = 64 * 1024
const DEFAULT_TIMEOUT_MS = 15_000

function within(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

async function resolveCwd(
  rootPath: string,
  requested?: string,
): Promise<{ root: string; target: string }> {
  const root = await realpath(rootPath)
  const candidate = requested === undefined || requested === '' ? root : resolve(root, requested)
  let target: string
  try {
    target = await realpath(candidate)
  } catch {
    throw notFound('目录不存在', 'WORKSPACE_PATH_NOT_FOUND')
  }
  if (!within(root, target)) {
    throw forbidden('只能进入当前会话工作区内的目录', 'WORKSPACE_PATH_OUTSIDE')
  }
  const info = await stat(target)
  if (!info.isDirectory()) {
    throw badRequest('终端工作目录必须是目录', 'WORKSPACE_NOT_DIRECTORY')
  }
  return { root, target }
}

function capOutput(value: string): string {
  if (value.length <= MAX_OUTPUT_CHARS) return value
  return value.slice(0, MAX_OUTPUT_CHARS)
}

/**
 * 在会话工作区内执行一条非交互 shell 命令。
 *
 * 命令设置了超时与输出上限，避免长时任务占用服务进程；仅允许工作区内的 cwd。
 *
 * @param session 会话（提供 workspaceDir）
 * @param input 命令、可选工作目录与超时时间（毫秒）
 * @returns 标准输出、标准错误、退出码、超时/截断标志与耗时
 * @throws 400 会话没有工作区、命令为空；404 工作目录不存在；403 工作目录越界
 */
export async function runWorkspaceTerminal(
  session: { workspaceDir: string | null },
  input: WorkspaceTerminalInput,
): Promise<WorkspaceTerminalResult> {
  assertLocalWorkspaceFs()
  if (session.workspaceDir === null || session.workspaceDir === '') {
    throw badRequest('当前会话没有可用的工作目录', 'SESSION_WORKSPACE_MISSING')
  }
  const command = input.command.trim()
  if (command === '') {
    throw badRequest('命令不能为空', 'WORKSPACE_COMMAND_EMPTY')
  }
  const { root, target } = await resolveCwd(session.workspaceDir, input.cwd)
  const timeout = Math.min(Math.max(input.timeoutMs ?? DEFAULT_TIMEOUT_MS, 100), DEFAULT_TIMEOUT_MS)
  const startedAt = Date.now()

  const execution = await new Promise<{
    stdout: string
    stderr: string
    exitCode: number | null
    timedOut: boolean
    truncated: boolean
  }>((resolveResult) => {
    exec(
      command,
      {
        cwd: target,
        timeout,
        maxBuffer: MAX_OUTPUT_CHARS,
        killSignal: 'SIGKILL',
        encoding: 'utf8',
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const output = capOutput(stdout)
        const errorOutput = capOutput(stderr)
        if (error === null) {
          resolveResult({
            stdout: output,
            stderr: errorOutput,
            exitCode: 0,
            timedOut: false,
            truncated: output.length < stdout.length || errorOutput.length < stderr.length,
          })
          return
        }
        const code = (error as NodeJS.ErrnoException & { code?: unknown }).code
        const truncated =
          code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ||
          output.length < stdout.length ||
          errorOutput.length < stderr.length
        const timedOut = !truncated && error.killed === true
        resolveResult({
          stdout: output,
          stderr: errorOutput,
          exitCode: typeof code === 'number' ? code : null,
          timedOut,
          truncated,
        })
      },
    )
  })

  return {
    command,
    cwd: relative(root, target) === '' ? '.' : relative(root, target),
    ...execution,
    durationMs: Date.now() - startedAt,
  }
}
