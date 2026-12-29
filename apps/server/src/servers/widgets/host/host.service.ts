/**
 * @name host.service.ts
 * @description Per-user Harness Host supervision (local development launcher).
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Per-user Harness Host supervision (local development launcher).
 *
 * DeepSeek Harness has no multi-user mode: `SessionPersistence.list()` carries
 * no caller identity, the workspace registry is process-global, and every
 * browser request shares one connection peer. The only isolation boundary that
 * does not require patching upstream is therefore **the process itself**:
 *
 * - one `dsh web` process per product user,
 * - `DSH_HOME` under `<repo>/.dsh/users/<userId>` (per-user workspace, session
 *   files, and projection cache),
 * - `COLAX_USER_SCOPE=<userId>` consumed by `@colax/session-persistence-mysql`
 *   so every MySQL row is stamped with its owner and never listed for others,
 * - `@colax/hola-host` publishes that scope over `/api/colax/identity`.
 *
 * This module starts those processes on demand and shuts them down with the
 * API server. A real deployment replaces the launcher with an orchestrator
 * (one sandbox/container per user); the wire contract stays the same.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { createWriteStream, existsSync, readFileSync } from 'node:fs'
import { lstat, mkdir, realpath, stat, symlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

import { sqliteFilePath } from '@common/database/client.js'
import { env } from '@common/libs/env.js'
import { AppError, badRequest } from '@common/libs/app-error.js'

/** Browser-facing facts about a running per-user Host. */
export interface UserHost {
  userId: string
  /** Browser URL including the Host's one-time token. */
  url: string
  /** Shared Host that serves the sign-in gate. */
  portalUrl: string
}

interface HostRecord extends UserHost {
  /** Cache key: the user id, plus the workspace directory when scoped. */
  key: string
  home: string
  workspaceDir?: string
  child: ChildProcess
  log: ReturnType<typeof createWriteStream>
}

const USER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const WEB_URL_PATTERN = /dsh web: (http:\/\/[^\s]+)/

const running = new Map<string, HostRecord>()
const pending = new Map<string, Promise<HostRecord>>()
const children = new Set<ChildProcess>()

let cachedRepoRoot: string | undefined

/** Walk up from the working directory to the pnpm workspace root. */
export function repoRoot(): string {
  if (cachedRepoRoot !== undefined) {
    return cachedRepoRoot
  }
  if (env.COLAX_RUNTIME_ROOT !== '') {
    cachedRepoRoot = resolve(env.COLAX_RUNTIME_ROOT)
    return cachedRepoRoot
  }
  let directory = process.cwd()
  for (let depth = 0; depth < 12; depth += 1) {
    if (existsSync(join(directory, 'pnpm-workspace.yaml'))) {
      cachedRepoRoot = directory
      return directory
    }
    const parent = dirname(directory)
    if (parent === directory) {
      break
    }
    directory = parent
  }
  throw new AppError(
    500,
    'HOST_LAUNCH_FAILED',
    'Cannot locate the workspace root (pnpm-workspace.yaml) to launch a Harness Host',
  )
}

function userHomeRoot(): string {
  return env.DSH_HOME_ROOT !== '' ? env.DSH_HOME_ROOT : join(repoRoot(), '.dsh', 'users')
}

/**
 * 确保每用户 DSH_HOME 目录存在；不要求共享 profiles 已初始化。
 * 供 Skills / MCP 资产同步使用，避免资产写入依赖 Host 首次启动。
 *
 * @param userId 用户 id
 * @returns 该用户 DSH_HOME 绝对路径
 */
export async function ensureUserDshHome(userId: string): Promise<string> {
  const home = join(userHomeRoot(), userId)
  await mkdir(home, { recursive: true })
  return home
}

/** Create `<home>/profiles` as a link to the repository's shared profile tree. */
export async function prepareHome(userId: string): Promise<string> {
  const home = join(userHomeRoot(), userId)
  const sharedProfiles = join(repoRoot(), '.dsh', 'profiles')
  if (!existsSync(sharedProfiles)) {
    throw new AppError(
      500,
      'HOST_LAUNCH_FAILED',
      `Missing Harness profile tree at ${sharedProfiles}; run "pnpm dsh --profile ${env.DSH_PROFILE}" once to create it`,
    )
  }

  await mkdir(home, { recursive: true })
  const link = join(home, 'profiles')
  try {
    await lstat(link)
  } catch {
    await symlink(sharedProfiles, link)
  }
  return home
}

const ABSOLUTE_PATH = /^(?:\/|[A-Za-z]:[\\/])/

/** Resolve the directory a session asked to run in, or reject it clearly. */
async function resolveWorkspace(workspaceDir: string): Promise<string> {
  if (!ABSOLUTE_PATH.test(workspaceDir)) {
    throw badRequest('workspaceDir must be an absolute path', 'INVALID_WORKSPACE_DIR')
  }
  try {
    const resolved = await realpath(workspaceDir)
    const info = await stat(resolved)
    if (!info.isDirectory()) {
      throw badRequest('workspaceDir must be a directory', 'INVALID_WORKSPACE_DIR')
    }
    return resolved
  } catch (error) {
    if (error instanceof AppError) {
      throw error
    }
    throw badRequest(`workspaceDir does not exist: ${workspaceDir}`, 'WORKSPACE_DIR_MISSING')
  }
}

/** Harness CLI 的启动命令与基础参数；打包运行时直接使用随包 Node 执行 dsh 入口。 */
export interface DshLauncher {
  command: string
  args: string[]
}

/**
 * 解析 Harness CLI 启动器。
 *
 * 打包运行时 node_modules/.bin 可能是符号链接，Tauri 资源打包会跳过符号链接，
 * 因此优先读取 `@deepseek-ai/dsh/package.json` 的 bin 并用当前 Node（随包 Node）执行入口。
 *
 * @returns 可执行命令与基础参数；未找到安装时返回 undefined
 */
export function resolveDshLauncher(): DshLauncher | undefined {
  const override = process.env.DSH_LAUNCH_COMMAND
  if (override !== undefined && override !== '') {
    return { command: override, args: ['dsh'] }
  }
  const packageDir = join(repoRoot(), 'node_modules', '@deepseek-ai', 'dsh')
  try {
    const pkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8')) as {
      bin?: string | Record<string, string>
    }
    const entry = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.dsh
    if (typeof entry === 'string') {
      const resolvedEntry = resolve(packageDir, entry)
      if (existsSync(resolvedEntry)) {
        return { command: process.execPath, args: [resolvedEntry] }
      }
    }
  } catch {
    // 回退到 .bin/dsh 或 pnpm 启动。
  }
  const bin = join(repoRoot(), 'node_modules', '.bin', 'dsh')
  if (existsSync(bin)) {
    return { command: bin, args: [] }
  }
  return undefined
}

/** Spawn one `dsh web` process and wait for the browser URL it prints. */
async function launchHost(userId: string, workspaceDir?: string): Promise<HostRecord> {
  const home = await prepareHome(userId)
  const resolvedDir = workspaceDir === undefined ? undefined : await resolveWorkspace(workspaceDir)
  const launcher = resolveDshLauncher() ?? { command: 'pnpm', args: ['dsh'] }
  const trustedHosts = env.COLAX_DSH_TRUSTED_HOSTS.split(',')
    .map((host) => host.trim())
    .filter((host) => host !== '')
  const args = [
    ...launcher.args,
    '--profile',
    env.DSH_PROFILE,
    '--no-open',
    '--host',
    '127.0.0.1',
    '--port',
    '0',
    ...trustedHosts.flatMap((host) => ['--trusted-host', host]),
  ]

  const child = spawn(launcher.command, args, {
    cwd: resolvedDir ?? repoRoot(),
    env: {
      ...process.env,
      DSH_HOME: home,
      COLAX_USER_SCOPE: userId,
      COLAX_PORTAL_URL: env.DSH_PORTAL_URL,
      STORAGE_DRIVER: env.STORAGE_DRIVER,
      SQLITE_PATH: sqliteFilePath,
      DATABASE_URL: env.DATABASE_URL,
      ...(env.COLAX_DEFAULT_PROVIDER === ''
        ? {}
        : { COLAX_DEFAULT_PROVIDER: env.COLAX_DEFAULT_PROVIDER }),
      ...(env.COLAX_DEFAULT_MODEL === '' ? {} : { COLAX_DEFAULT_MODEL: env.COLAX_DEFAULT_MODEL }),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.add(child)

  const log = createWriteStream(join(home, 'host.log'), { flags: 'a' })
  const output: string[] = []
  let onUrl: ((url: string) => void) | undefined

  child.stdout?.on('data', (chunk: Buffer) => {
    log.write(chunk)
    const text = chunk.toString('utf8')
    output.push(text)
    if (output.length > 200) {
      output.shift()
    }
    const match = WEB_URL_PATTERN.exec(output.join(''))
    if (match?.[1] !== undefined) {
      onUrl?.(match[1])
    }
  })
  child.stderr?.on('data', (chunk: Buffer) => {
    log.write(chunk)
  })

  let detachExit: (() => void) | undefined
  const url = await new Promise<string>((resolvePromise, rejectPromise) => {
    let settled = false
    const fail = (error: Error): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      child.kill('SIGTERM')
      rejectPromise(
        new AppError(503, 'HOST_LAUNCH_FAILED', `Harness Host failed to start: ${error.message}`, {
          log: join(home, 'host.log'),
          tail: output.join('').slice(-400),
        }),
      )
    }
    const timer = setTimeout(() => {
      fail(new Error(`did not print a browser URL within ${env.DSH_START_TIMEOUT_SECONDS}s`))
    }, env.DSH_START_TIMEOUT_SECONDS * 1_000)

    const onExit = (code: number | null, signal: NodeJS.Signals | null): void => {
      fail(new Error(`exited early (code=${String(code)}, signal=${String(signal)})`))
    }
    child.once('exit', onExit)
    child.once('error', fail)
    detachExit = () => child.removeListener('exit', onExit)

    onUrl = (value: string) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      detachExit?.()
      resolvePromise(value)
    }
  })

  return {
    userId,
    key: hostKey(userId, resolvedDir),
    home,
    workspaceDir: resolvedDir,
    url,
    portalUrl: env.DSH_PORTAL_URL,
    child,
    log,
  }
}

function hostKey(userId: string, workspaceDir?: string): string {
  return workspaceDir === undefined ? userId : `${userId}:${workspaceDir}`
}

function describe(record: HostRecord): UserHost {
  return { userId: record.userId, url: record.url, portalUrl: record.portalUrl }
}

/**
 * Ensure the signed-in user's own Host is running, and return its browser URL.
 * A workspace directory selects a Host process rooted at that directory, which
 * is how DeepSeek Harness decides its default workspace.
 */
export async function ensureUserHost(userId: string, workspaceDir?: string): Promise<UserHost> {
  if (!USER_ID_PATTERN.test(userId)) {
    throw badRequest('Invalid user id', 'INVALID_USER_ID')
  }
  if (env.DSH_LAUNCHER === 'disabled') {
    throw new AppError(
      503,
      'HOST_LAUNCHER_DISABLED',
      'Per-user Harness Hosts are not enabled on this server',
    )
  }

  const key = hostKey(userId, workspaceDir)
  const live = running.get(key)
  if (live !== undefined) {
    return describe(live)
  }

  const inflight = pending.get(key)
  if (inflight !== undefined) {
    return describe(await inflight)
  }

  if (running.size + pending.size >= env.DSH_MAX_HOSTS) {
    throw new AppError(
      503,
      'HOST_CAPACITY',
      `At most ${env.DSH_MAX_HOSTS} per-user Harness Hosts may run at once`,
    )
  }

  const promise = launchHost(userId, workspaceDir)
    .then((record) => {
      running.set(key, record)
      record.child.once('exit', () => {
        if (running.get(key) === record) {
          running.delete(key)
        }
        children.delete(record.child)
        record.child.stdout?.destroy()
        record.child.stderr?.destroy()
        record.log.end()
      })
      return record
    })
    .finally(() => {
      pending.delete(userId)
    })

  pending.set(key, promise)
  return describe(await promise)
}

/** Stop every per-user Host this server started. */
export async function stopUserHosts(): Promise<void> {
  pending.clear()
  running.clear()
  const alive = [...children]
  children.clear()

  await Promise.all(
    alive.map(
      (child) =>
        new Promise<void>((resolvePromise) => {
          if (child.exitCode !== null || child.signalCode !== null) {
            resolvePromise()
            return
          }
          const force = setTimeout(() => child.kill('SIGKILL'), 5_000)
          child.once('exit', () => {
            clearTimeout(force)
            resolvePromise()
          })
          child.kill('SIGTERM')
        }),
    ),
  )
}
