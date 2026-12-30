/**
 * @name prune-desktop-runtime.mjs
 * @description 精简桌面本地运行时：删除开发产物、跨平台残留与本地 SDK 模式未使用的上游包，并对 Server 依赖去重、瘦身随包 Node。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

/** P2：本地 SDK 模式不执行 Office 转换；dsh-office-kit 在请求转换器时才按需解析 Kit，缺失会优雅降级。 */
export const PRUNED_PACKAGE_PREFIXES = [
  '@deepseek-ai/libreoffice-kit',
  'sherpa-onnx',
  '@deepseek-ai/dsh-experimental-speech-to-text',
  '@deepseek-ai/dsh-experimental-voice-input',
  '@deepseek-ai/dsh-experimental-client-ui-voice-input',
  '@deepseek-ai/dsh-experimental-inspector',
  '@deepseek-ai/dsh-client-ui-sidebar-documentpreview',
  '@deepseek-ai/dsh-experimental-client-ui-forge',
  '@deepseek-ai/dsh-experimental-client-ui-stats',
  '@deepseek-ai/dsh-experimental-session-inspector',
]

/** P1：桌面端由 Hola 自有界面经 SDK JSON-RPC 驱动对话，不加载 DSH Web UI 与文档预览前端。 */
export const PRUNED_PACKAGES = new Set([
  '@deepseek-ai/dsh-web-app',
  '@deepseek-ai/dsh-web-frontend',
  '@deepseek-ai/dsh-client-ui-chat',
  '@deepseek-ai/dsh-client-ui-conversation',
])

/** 部署产物中不需要的源码与文档后缀；保留 JS/JSON/原生模块/压缩资源。 */
export const DEV_FILE_EXTENSIONS = new Set([
  '.map',
  '.ts',
  '.cts',
  '.mts',
  '.tsx',
  '.md',
  '.mdx',
  '.txt',
  '.pdb',
])

/** 仅当包同时带有 lib/ 或 dist/ 构建产物时，才允许删除其源码与文档目录。 */
export const DEV_DIRECTORY_NAMES = new Set([
  'src',
  'docs',
  'test',
  'tests',
  '__tests__',
  'fixtures',
  'examples',
  'coverage',
])

const PLATFORM_TOKEN = /(win32|darwin|linux)-(x64|arm64|ia32|arm)/

/**
 * 判断依赖是否在精简白名单之外。
 *
 * @param {string} name package.json 中的包名
 * @returns {boolean} true 表示应整包移除
 */
export function shouldPrunePackage(name) {
  if (typeof name !== 'string' || name === '') return false
  if (PRUNED_PACKAGES.has(name)) return true
  return PRUNED_PACKAGE_PREFIXES.some(
    (prefix) => name === prefix || name.startsWith(`${prefix}-`) || name.startsWith(`${prefix}/`),
  )
}

/**
 * 判断单个文件是否属于开发期产物。
 *
 * @param {string} relativePath 相对包根目录的路径
 * @returns {boolean} true 表示可删除
 */
export function isDevArtifact(relativePath) {
  const normalized = relativePath.split(sep).join('/')
  const lastDot = normalized.lastIndexOf('.')
  if (lastDot < 0) return false
  return DEV_FILE_EXTENSIONS.has(normalized.slice(lastDot))
}

/**
 * 判断路径是否属于其它平台的原生产物或调试符号。
 *
 * @param {string} relativePath 相对运行时根目录的路径
 * @param {string} platform Node process.platform
 * @param {string} arch Node process.arch
 * @returns {boolean} true 表示在当前平台不会被加载
 */
export function isForeignPlatformArtifact(relativePath, platform, arch) {
  const normalized = relativePath.split(sep).join('/')
  if (normalized.endsWith('.pdb')) return true
  const current = `${platform}-${arch}`
  return normalized.split('/').some((segment) => {
    const token = PLATFORM_TOKEN.exec(segment)?.[0]
    return token !== undefined && token !== current
  })
}

function readPackageJson(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  } catch {
    return undefined
  }
}

function walk(dir, visit) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (visit(full, entry) === false) continue
    if (entry.isDirectory()) walk(full, visit)
  }
}

function directorySize(dir) {
  let total = 0
  walk(dir, (full, entry) => {
    if (entry.isFile() || entry.isSymbolicLink()) {
      try {
        total += statSync(full, { throwIfNoEntry: false })?.size ?? 0
      } catch {
        // 跨平台符号链接可能不可 stat，忽略其自身大小。
      }
    }
    return true
  })
  return total
}

function entrySize(path) {
  try {
    const info = statSync(path, { throwIfNoEntry: false })
    if (!info) return 0
    return info.isDirectory() ? directorySize(path) : info.size
  } catch {
    return 0
  }
}

function collectPlanPaths(collector) {
  const sorted = [...collector].toSorted((a, b) => a.length - b.length)
  const kept = []
  for (const path of sorted) {
    // 按长度升序后，只需与已保留的祖先比较即可过滤重复删除项。
    if (kept.some((ancestor) => path.startsWith(`${ancestor}${sep}`))) continue
    kept.push(path)
  }
  let bytes = 0
  for (const path of kept) bytes += entrySize(path)
  return { paths: kept, bytes }
}

function walkModuleTree(moduleDir, runtimeDir, collector) {
  if (!existsSync(moduleDir)) return
  walk(moduleDir, (full, entry) => {
    // Tauri 资源打包会校验全部符号链接；整包裁剪后必须清理残留的悬空 .bin 链接。
    if (entry.isSymbolicLink()) {
      if (!existsSync(full)) collector.add(full)
      return false
    }
    if (!entry.isDirectory()) {
      const rel = relative(runtimeDir, full)
      if (isDevArtifact(rel) || isForeignPlatformArtifact(rel, process.platform, process.arch)) {
        collector.add(full)
      }
      return true
    }
    const pkg = readPackageJson(full)
    if (pkg !== undefined) {
      const name = typeof pkg.name === 'string' ? pkg.name : relative(moduleDir, full)
      if (shouldPrunePackage(name)) {
        collector.add(full)
        return false
      }
    }
    const hasBuildOutput =
      existsSync(join(full, 'lib')) ||
      existsSync(join(full, 'dist')) ||
      existsSync(join(dirname(full), 'lib')) ||
      existsSync(join(dirname(full), 'dist'))
    if (hasBuildOutput && DEV_DIRECTORY_NAMES.has(entry.name)) {
      collector.add(full)
      return false
    }
    const rel = relative(runtimeDir, full)
    if (isForeignPlatformArtifact(rel, process.platform, process.arch)) {
      collector.add(full)
      return false
    }
    return true
  })
}

/**
 * 生成运行时精简计划；不会修改磁盘。
 *
 * @param {string} runtimeDir 已部署的 `src-tauri/resources/runtime` 目录
 * @returns {{paths: string[], bytes: number}} 待删除路径与预计释放字节
 */
export function collectPrunePlan(runtimeDir) {
  const root = resolve(runtimeDir)
  const collector = new Set()
  walkModuleTree(join(root, 'node_modules'), root, collector)
  walkModuleTree(join(root, 'server', 'node_modules'), root, collector)
  return collectPlanPaths(collector)
}

/**
 * 删除 Server 侧与运行时根目录版本完全一致的重复依赖。
 * Node ESM 会沿父目录查找 `node_modules`，因此重复包可直接移除。
 *
 * @param {string} runtimeDir 已部署的运行时根目录
 * @returns {{paths: string[], bytes: number}} 待删除路径与预计释放字节
 */
export function collectServerDedupePlan(runtimeDir) {
  const root = resolve(runtimeDir)
  const serverModules = join(root, 'server', 'node_modules')
  const rootModules = join(root, 'node_modules')
  if (!existsSync(serverModules) || !existsSync(rootModules)) return { paths: [], bytes: 0 }
  const collector = new Set()
  const scopes = readdirSync(serverModules, { withFileTypes: true }).filter((item) =>
    item.isDirectory(),
  )
  for (const scope of scopes) {
    const candidates = scope.name.startsWith('@')
      ? readdirSync(join(serverModules, scope.name), { withFileTypes: true })
          .filter((item) => item.isDirectory())
          .map((item) => ({
            name: `${scope.name}/${item.name}`,
            dir: join(serverModules, scope.name, item.name),
            rootDir: join(rootModules, scope.name, item.name),
          }))
      : [
          {
            name: scope.name,
            dir: join(serverModules, scope.name),
            rootDir: join(rootModules, scope.name),
          },
        ]
    for (const candidate of candidates) {
      const local = readPackageJson(candidate.dir)
      const shared = readPackageJson(candidate.rootDir)
      if (local?.version !== undefined && local.version === shared?.version) {
        collector.add(candidate.dir)
      }
    }
  }
  return collectPlanPaths(collector)
}

/**
 * 执行精简计划。
 *
 * @param {{paths: string[]}} plan `collectPrunePlan` 或 `collectServerDedupePlan` 的结果
 * @returns {number} 实际删除的顶层条目数量
 */
export function applyPrunePlan(plan) {
  let removed = 0
  for (const path of plan.paths) {
    // 悬空符号链接 existsSync 为 false，必须用 lstat 判定其自身是否存在。
    if (lstatSync(path, { throwIfNoEntry: false }) === undefined) continue
    rmSync(path, { recursive: true, force: true })
    removed += 1
  }
  return removed
}

/**
 * 对随包 Node 二进制去符号并重新 ad-hoc 签名，降低 macOS/Linux 安装包体积。
 *
 * @param {string} nodePath 随包 Node 可执行文件路径
 * @param {string} platform 目标平台，默认当前平台
 * @returns {{before: number, after: number, slimmed: boolean}} 瘦身前后字节与是否执行
 */
export function slimNodeBinary(nodePath, platform = process.platform) {
  const before = entrySize(nodePath)
  if (platform !== 'darwin' && platform !== 'linux')
    return { before, after: before, slimmed: false }
  const args = platform === 'darwin' ? ['-x', nodePath] : ['--strip-unneeded', nodePath]
  execFileSync(platform === 'darwin' ? 'strip' : 'strip', args, { stdio: 'ignore' })
  // strip 会使 Mach-O 原有签名失效，重新 ad-hoc 签名以满足 Tauri 的 codesign --verify --deep --strict。
  if (platform === 'darwin') {
    execFileSync('codesign', ['-s', '-', '--force', nodePath], { stdio: 'ignore' })
  }
  const version = execFileSync(nodePath, ['-v'], { encoding: 'utf8' }).trim()
  if (!version.startsWith('v')) throw new Error(`随包 Node 瘦身校验失败：${version}`)
  return { before, after: entrySize(nodePath), slimmed: true }
}

/**
 * 收集删除整包后新产生的悬空符号链接；Tauri 资源打包会校验每个资源路径必须可达。
 *
 * @param {string} runtimeDir 运行时根目录
 * @returns {{paths: string[], bytes: number}} 待删除的悬空链接
 */
export function collectDanglingSymlinkPlan(runtimeDir) {
  const root = resolve(runtimeDir)
  const collector = new Set()
  for (const moduleDir of [join(root, 'node_modules'), join(root, 'server', 'node_modules')]) {
    if (!existsSync(moduleDir)) continue
    walk(moduleDir, (full, entry) => {
      if (entry.isSymbolicLink() && !existsSync(full)) collector.add(full)
      return !entry.isSymbolicLink()
    })
  }
  return { paths: [...collector], bytes: 0 }
}

/**
 * 对已部署的运行时执行完整精简（P0～P2）。
 *
 * @param {string} runtimeDir 运行时根目录
 * @returns {{prune: {paths: number, bytes: number}, dedupe: {paths: number, bytes: number}}}
 */
export function pruneRuntime(runtimeDir) {
  const prunePlan = collectPrunePlan(runtimeDir)
  let removedPrune = applyPrunePlan(prunePlan)
  // 整包删除后 .bin 链接才会变为悬空，需要二次扫描清理。
  const dangling = collectDanglingSymlinkPlan(runtimeDir)
  removedPrune += applyPrunePlan(dangling)
  const dedupePlan = collectServerDedupePlan(runtimeDir)
  const removedDedupe = applyPrunePlan(dedupePlan)
  // Server 去重同样会让其 .bin 链接失效，最后再扫一次。
  removedPrune += applyPrunePlan(collectDanglingSymlinkPlan(runtimeDir))
  return {
    prune: { paths: removedPrune, bytes: prunePlan.bytes },
    dedupe: { paths: removedDedupe, bytes: dedupePlan.bytes },
  }
}

if (
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)
) {
  const target = process.argv[2]
  if (!target) {
    console.error('用法：node scripts/prune-desktop-runtime.mjs <runtimeDir>')
    process.exitCode = 1
  } else {
    const report = pruneRuntime(target)
    console.log(
      `[desktop-runtime] prune: ${report.prune.paths} 项，释放 ${(report.prune.bytes / 1048576).toFixed(1)} MB；` +
        `server 去重 ${report.dedupe.paths} 项，释放 ${(report.dedupe.bytes / 1048576).toFixed(1)} MB`,
    )
  }
}
