/**
 * @name build-web-online.mjs
 * @description 在线版桌面端前端构建：注入 online 版本标记与默认云端地址。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { pnpmInvocation } from './pnpm-runner.mjs'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const invocation = pnpmInvocation(['build'])
const result = spawnSync(invocation.command, invocation.args, {
  cwd: appDir,
  stdio: 'inherit',
  shell: invocation.shell,
  env: {
    ...process.env,
    VITE_HOLA_EDITION: 'online',
    VITE_DESKTOP_API_BASE: process.env.VITE_DESKTOP_API_BASE ?? 'https://api.colamuse.com',
  },
})

if (result.error) {
  throw result.error
}
process.exit(result.status ?? 1)
