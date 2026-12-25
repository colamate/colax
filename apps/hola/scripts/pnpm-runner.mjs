/**
 * @name pnpm-runner.mjs
 * @description 跨平台解析 pnpm 可执行入口，避免 Windows 下直接 spawn pnpm 失败。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync } from 'node:fs'

/** 为 Windows cmd.exe 参数加引号；脚本参数均为仓库内固定值，不来自用户输入。 */
function quoteCmdArg(value) {
  return /[\s"&|<>^()]/.test(value) ? `"${value.replaceAll('"', '\\"')}"` : value
}

/**
 * 解析当前进程应使用的 pnpm 调用方式。
 *
 * @param {string[]} args 传给 pnpm 的参数
 * @returns {{ command: string, args: string[], shell: boolean }} spawn/execFile 可用的调用描述
 */
export function pnpmInvocation(args) {
  const execPath = process.env.npm_execpath
  if (execPath && existsSync(execPath)) {
    if (/\.(?:c?js|mjs)$/i.test(execPath)) {
      return { command: process.execPath, args: [execPath, ...args], shell: false }
    }
    if (!/\.(?:cmd|bat)$/i.test(execPath)) {
      return { command: execPath, args, shell: false }
    }
  }
  if (process.platform === 'win32') {
    // pnpm 在 Windows 上以 pnpm.cmd 提供，必须交给 cmd 解析。
    const line = ['pnpm.cmd', ...args].map(quoteCmdArg).join(' ')
    return { command: process.env.ComSpec ?? 'cmd.exe', args: ['/d', '/c', line], shell: false }
  }
  return { command: 'pnpm', args, shell: false }
}
