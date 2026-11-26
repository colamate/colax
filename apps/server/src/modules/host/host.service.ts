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
import { createWriteStream, existsSync } from 'node:fs'
import { lstat, mkdir, symlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { env } from '../../config/env.js'
import { AppError, badRequest } from '../../lib/app-error.js'

/** Browser-facing facts about a running per-user Host. */
export interface UserHost {
  userId: string
  /** Browser URL including the Host's one-time token. */
  url: string
  /** Shared Host that serves the sign-in gate. */
  portalUrl: string
}

interface HostRecord extends UserHost {
  home: string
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
function repoRoot(): string {
  if (cachedRepoRoot !== undefined) {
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

/** Create `<home>/profiles` as a link to the repository's shared profile tree. */
async function prepareHome(userId: string): Promise<string> {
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

/** Spawn one `dsh web` process and wait for the browser URL it prints. */
async function launchHost(userId: string): Promise<HostRecord> {
  const home = await prepareHome(userId)
  const command = process.env.DSH_LAUNCH_COMMAND ?? 'pnpm'
  const trustedHosts = env.COLAX_DSH_TRUSTED_HOSTS.split(',')
    .map((host) => host.trim())
    .filter((host) => host !== '')
  const args = [
    'dsh',
    '--profile',
    env.DSH_PROFILE,
    '--no-open',
    '--host',
    '127.0.0.1',
    '--port',
    '0',
    ...trustedHosts.flatMap((host) => ['--trusted-host', host]),
  ]

  const child = spawn(command, args, {
    cwd: repoRoot(),
    env: {
      ...process.env,
      DSH_HOME: home,
      COLAX_USER_SCOPE: userId,
      COLAX_PORTAL_URL: env.DSH_PORTAL_URL,
      DATABASE_URL: env.DATABASE_URL,
      COLAX_MOCK_API_KEY: process.env.COLAX_MOCK_API_KEY ?? 'mock-key',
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

  return { userId, url, portalUrl: env.DSH_PORTAL_URL, home, child, log }
}

function describe(record: HostRecord): UserHost {
  return { userId: record.userId, url: record.url, portalUrl: record.portalUrl }
}

/** Ensure the signed-in user's own Host is running, and return its browser URL. */
export async function ensureUserHost(userId: string): Promise<UserHost> {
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

  const live = running.get(userId)
  if (live !== undefined) {
    return describe(live)
  }

  const inflight = pending.get(userId)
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

  const promise = launchHost(userId)
    .then((record) => {
      running.set(userId, record)
      record.child.once('exit', () => {
        if (running.get(userId) === record) {
          running.delete(userId)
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

  pending.set(userId, promise)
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
