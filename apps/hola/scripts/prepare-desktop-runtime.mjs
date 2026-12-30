/**
 * @name prepare-desktop-runtime.mjs
 * @description 准备 Tauri 桌面端本地运行时资源：Server 部署包、Harness 依赖、Hola 插件与 profile。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { pruneRuntime, slimNodeBinary } from './prune-desktop-runtime.mjs'
import { pnpmInvocation } from './pnpm-runner.mjs'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const holaDir = resolve(scriptDir, '..')
const repoRoot = resolve(holaDir, '../..')
const runtimeDir = resolve(holaDir, 'src-tauri/resources/runtime')

function run(command, args, options = {}) {
  console.log(`[desktop-runtime] ${command} ${args.join(' ')}`)
  execFileSync(command, args, { cwd: repoRoot, stdio: 'inherit', ...options })
}

function runPnpm(args) {
  const invocation = pnpmInvocation(args)
  run(invocation.command, invocation.args, { shell: invocation.shell })
}

rmSync(runtimeDir, { recursive: true, force: true })

// 1. 构建 Server、Harness 插件与共享产物。
runPnpm(['--filter', '@colax/contracts', 'build'])
runPnpm(['--filter', '@colax/server', 'build'])
for (const plugin of [
  '@colax/hola-brand',
  '@colax/hola-account',
  '@colax/hola-host',
  '@colax/chat-stream-bridge',
  '@colax/hola-webcli',
  '@colax/session-persistence-mysql',
  '@colax/session-persistence-sqlite',
]) {
  runPnpm(['--filter', plugin, 'build'])
}

// 2. 先部署 Harness 与 Hola 插件依赖到运行时根目录；hoisted 让资源打包不依赖符号链接。
runPnpm([
  '--filter',
  '@colax/desktop-runtime',
  'deploy',
  '--prod',
  '--config.node-linker=hoisted',
  runtimeDir,
])

// 3. 部署 Server 生产依赖并补上构建产物（deploy 会携带包文件）。
const serverDir = resolve(runtimeDir, 'server')
runPnpm([
  '--filter',
  '@colax/server',
  'deploy',
  '--prod',
  '--config.node-linker=hoisted',
  serverDir,
])
if (!existsSync(resolve(repoRoot, 'apps/server/dist/index.js'))) {
  throw new Error('apps/server/dist/index.js 缺失，请确认 Server 构建成功')
}
cpSync(resolve(repoRoot, 'apps/server/dist'), resolve(serverDir, 'dist'), { recursive: true })
if (!existsSync(resolve(runtimeDir, 'server/dist/index.js'))) {
  throw new Error('桌面运行时缺少 Server 入口：resources/runtime/server/dist/index.js')
}
if (
  !existsSync(resolve(runtimeDir, 'node_modules/@colax/session-persistence-sqlite/lib/index.js'))
) {
  throw new Error('桌面运行时缺少 session-persistence-sqlite 构建产物')
}

// 4. 复制当前平台 Node 二进制作为本地 Server 的运行时入口。
const nodeName = process.platform === 'win32' ? 'node.exe' : 'node'
const nodeTarget = resolve(runtimeDir, 'bin', nodeName)
mkdirSync(dirname(nodeTarget), { recursive: true })
cpSync(process.execPath, nodeTarget)
if (process.platform !== 'win32') {
  const nodeSlim = slimNodeBinary(nodeTarget)
  chmodSync(nodeTarget, 0o755)
  console.log(
    `[desktop-runtime] node slim: ${(nodeSlim.before / 1048576).toFixed(1)} MB → ${(nodeSlim.after / 1048576).toFixed(1)} MB`,
  )
}

// 5. 放置 DSH profile 模板；运行时按 STORAGE_DRIVER 自动选择 MySQL 或 SQLite 后端。
cpSync(resolve(holaDir, 'desktop-runtime/profiles'), resolve(runtimeDir, '.dsh/profiles'), {
  recursive: true,
})
// Tauri 资源打包会跳过符号链接，profile 依赖以真实目录复制，保证 Cordis 可解析插件。
const profileModules = resolve(runtimeDir, '.dsh/profiles/node_modules/@colax')
for (const name of [
  'hola-brand',
  'hola-account',
  'hola-host',
  'hola-webcli',
  'session-persistence-mysql',
  'session-persistence-sqlite',
]) {
  cpSync(resolve(runtimeDir, 'node_modules/@colax', name), resolve(profileModules, name), {
    recursive: true,
  })
}
mkdirSync(resolve(runtimeDir, '.dsh/workspaces'), { recursive: true })

// 6. 复制 WebCli_PRO（Chrome 扩展 + 本地 daemon + CLI），供设置页安装与本地桥接使用。
cpSync(
  resolve(repoRoot, 'packages/chrome-plugin/webcli'),
  resolve(runtimeDir, 'chrome-plugin/webcli'),
  {
    recursive: true,
  },
)

// 7. P0～P2 精简：去掉开发产物、跨平台残留、未使用的上游 Web/Office/语音包，并去重 Server 依赖。
if (process.env.HOLA_DESKTOP_RUNTIME_KEEP_FULL !== '1') {
  const report = pruneRuntime(runtimeDir)
  console.log(
    `[desktop-runtime] prune: ${report.prune.paths} 项（释放 ${(report.prune.bytes / 1048576).toFixed(1)} MB）；` +
      `server 去重 ${report.dedupe.paths} 项（释放 ${(report.dedupe.bytes / 1048576).toFixed(1)} MB）`,
  )
}

console.log(`[desktop-runtime] ready: ${runtimeDir}`)
