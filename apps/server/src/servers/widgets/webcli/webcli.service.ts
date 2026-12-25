/**
 * @name webcli.service.ts
 * @description WebCli_PRO 本地桥接服务：daemon 状态、启动/停止、命令转发与 Chrome 扩展安装目录管理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { cp, mkdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import { env } from '@common/libs/env.js'
import { AppError } from '@common/libs/app-error.js'
import { repoRoot } from '@widget/host/host.service.js'

/** WebCli_PRO 扩展连接的单个 Chrome Profile。 */
export interface WebcliProfile {
  readonly contextId: string
  readonly extensionVersion: string | null
  readonly lastSeenAt: number | null
}

/** WebCli_PRO 桥接状态（daemon + 扩展连接）。 */
export interface WebcliStatus {
  readonly enabled: boolean
  readonly daemonRunning: boolean
  readonly extensionConnected: boolean
  readonly extensionVersion: string | null
  readonly extensionCompatRange: string | null
  readonly contextId: string | null
  readonly profiles: readonly WebcliProfile[]
  readonly port: number
  readonly daemonVersion: string | null
  readonly profileRequired: boolean
  readonly error: string | null
}

/** Chrome 扩展安装信息与操作步骤。 */
export interface WebcliInstallInfo {
  readonly enabled: boolean
  readonly extensionVersion: string | null
  readonly sourceDir: string
  readonly installDir: string
  readonly sourceExists: boolean
  readonly installed: boolean
  readonly port: number
  readonly chromeExtensionsUrl: string
  readonly steps: readonly string[]
}

/** 转发给 WebCli_PRO daemon 的命令。 */
export interface WebcliCommandInput {
  readonly action: string
  readonly session?: string
  readonly timeout?: number
  readonly [key: string]: unknown
}

/** WebCli_PRO daemon 命令结果。 */
export interface WebcliCommandResult {
  readonly ok: boolean
  readonly data: unknown
  readonly page: string | null
}

/** 服务函数可覆盖的运行时选项，供测试注入临时目录与假 daemon 地址。 */
export interface WebcliOptions {
  readonly baseUrl?: string
  readonly root?: string
  readonly installDir?: string
  readonly enabled?: boolean
}

interface DaemonStatusPayload {
  ok?: boolean
  product?: string
  daemonVersion?: string
  extensionConnected?: boolean
  extensionVersion?: string
  extensionCompatRange?: string
  contextId?: string
  profileRequired?: boolean
  profiles?: Array<{
    contextId?: string
    extensionVersion?: string
    lastSeenAt?: number
  }>
}

interface DaemonCommandPayload {
  ok?: boolean
  data?: unknown
  page?: string
  error?: string
  errorCode?: string
  errorHint?: string
}

const DAEMON_HEADERS = { 'X-OpenCLI': '1' } as const
const DAEMON_START_TIMEOUT_MS = 4000
const DAEMON_PING_TIMEOUT_MS = 800
const DAEMON_STATUS_TIMEOUT_MS = 1500
const DAEMON_COMMAND_DEFAULT_TIMEOUT_SECONDS = 120
const CHROME_EXTENSIONS_URL = 'chrome://extensions'

let commandCounter = 0

/** 解析 WebCli_PRO 包根目录：显式配置 → 桌面运行时资源 → 仓库路径。 */
export function resolveWebcliRoot(override?: string): string {
  if (override !== undefined && override !== '') return resolve(override)
  if (env.WEBCLI_PRO_ROOT !== '') return resolve(env.WEBCLI_PRO_ROOT)
  const repoCandidate = join(repoRoot(), 'packages', 'chrome-plugin', 'webcli')
  const candidates: string[] = []
  if (env.COLAX_RUNTIME_ROOT !== '') {
    candidates.push(join(env.COLAX_RUNTIME_ROOT, 'chrome-plugin', 'webcli'))
  }
  candidates.push(repoCandidate)
  return candidates.find((candidate) => existsSync(candidate)) ?? repoCandidate
}

/** 解析扩展安装目录：显式配置 → `~/.hola/chrome-plugin/webcli/extension`。 */
export function resolveExtensionInstallDir(override?: string): string {
  if (override !== undefined && override !== '') return resolve(override)
  if (env.WEBCLI_INSTALL_DIR !== '') return resolve(env.WEBCLI_INSTALL_DIR)
  return join(homedir(), '.hola', 'chrome-plugin', 'webcli', 'extension')
}

/** 解析 daemon 基地址。 */
export function resolveDaemonBaseUrl(override?: string): string {
  if (override !== undefined && override !== '') return override.replace(/\/+$/, '')
  return `http://127.0.0.1:${env.WEBCLI_DAEMON_PORT}`
}

function readExtensionVersion(extensionDir: string): string | null {
  try {
    const manifest = JSON.parse(readFileSync(join(extensionDir, 'manifest.json'), 'utf8')) as {
      version?: unknown
    }
    return typeof manifest.version === 'string' ? manifest.version : null
  } catch {
    return null
  }
}

function emptyStatus(error: string | null = null, enabled = env.WEBCLI_ENABLED): WebcliStatus {
  return {
    enabled,
    daemonRunning: false,
    extensionConnected: false,
    extensionVersion: null,
    extensionCompatRange: null,
    contextId: null,
    profiles: [],
    port: env.WEBCLI_DAEMON_PORT,
    daemonVersion: null,
    profileRequired: false,
    error,
  }
}

/**
 * 把 daemon `/status` 原始响应归一化为产品状态。
 *
 * @param payload daemon 返回的 JSON
 * @returns 前端可直接消费的状态对象
 */
export function normalizeDaemonStatus(
  payload: DaemonStatusPayload,
  enabled = env.WEBCLI_ENABLED,
): WebcliStatus {
  const profiles = (payload.profiles ?? [])
    .filter((item) => typeof item.contextId === 'string' && item.contextId !== '')
    .map((item) => ({
      contextId: item.contextId as string,
      extensionVersion: item.extensionVersion ?? null,
      lastSeenAt: typeof item.lastSeenAt === 'number' ? item.lastSeenAt : null,
    }))
  return {
    enabled,
    daemonRunning: true,
    extensionConnected: payload.extensionConnected === true,
    extensionVersion: payload.extensionVersion ?? null,
    extensionCompatRange: payload.extensionCompatRange ?? null,
    contextId: payload.contextId ?? null,
    profiles,
    port: env.WEBCLI_DAEMON_PORT,
    daemonVersion: payload.daemonVersion ?? null,
    profileRequired: payload.profileRequired === true,
    error: null,
  }
}

async function daemonFetch(
  path: string,
  init: RequestInit = {},
  timeoutMs = DAEMON_STATUS_TIMEOUT_MS,
  baseUrl?: string,
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('X-OpenCLI', DAEMON_HEADERS['X-OpenCLI'])
  return fetch(`${resolveDaemonBaseUrl(baseUrl)}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  })
}

async function pingDaemon(baseUrl?: string): Promise<boolean> {
  try {
    const response = await daemonFetch('/ping', { method: 'GET' }, DAEMON_PING_TIMEOUT_MS, baseUrl)
    return response.ok
  } catch {
    return false
  }
}

async function fetchDaemonStatus(baseUrl?: string): Promise<DaemonStatusPayload | null> {
  try {
    const response = await daemonFetch(
      '/status',
      { method: 'GET' },
      DAEMON_STATUS_TIMEOUT_MS,
      baseUrl,
    )
    if (!response.ok) return null
    return (await response.json()) as DaemonStatusPayload
  } catch {
    return null
  }
}

function isEnabled(options: WebcliOptions): boolean {
  return options.enabled ?? env.WEBCLI_ENABLED
}

function requireEnabled(options: WebcliOptions): void {
  if (!isEnabled(options)) {
    throw new AppError(
      503,
      'WEBCLI_DISABLED',
      '当前部署未启用 WebCLI 本地桥接（云端模式请切换到桌面本地模式）',
    )
  }
}

/**
 * 读取 WebCLI 桥接状态；daemon 未启动时返回 `daemonRunning: false` 而非抛错。
 *
 * @param options 可选覆盖项（测试用）
 * @returns 归一化后的桥接状态
 */
export async function getWebcliStatus(options: WebcliOptions = {}): Promise<WebcliStatus> {
  const enabled = isEnabled(options)
  if (!enabled) return emptyStatus(null, false)
  const payload = await fetchDaemonStatus(options.baseUrl)
  if (payload === null) {
    return emptyStatus((await pingDaemon(options.baseUrl)) ? 'WebCLI 服务响应异常' : null, enabled)
  }
  return normalizeDaemonStatus(payload, enabled)
}

/**
 * 确保 WebCli_PRO daemon 已启动；未运行时以 detached 子进程拉起并等待 `/ping` 就绪。
 *
 * @param options 可选覆盖项（测试用）
 * @returns 启动后的桥接状态
 * @throws {AppError} 部署未启用、daemon 脚本缺失或启动超时时抛出
 */
export async function ensureWebcliDaemon(options: WebcliOptions = {}): Promise<WebcliStatus> {
  requireEnabled(options)
  if (await pingDaemon(options.baseUrl)) {
    return getWebcliStatus(options)
  }
  const root = resolveWebcliRoot(options.root)
  const daemonScript = join(root, 'src', 'daemon.js')
  if (!existsSync(daemonScript)) {
    throw new AppError(500, 'WEBCLI_DAEMON_MISSING', `未找到 WebCLI daemon 脚本：${daemonScript}`)
  }
  const child = spawn(process.execPath, [daemonScript], {
    detached: true,
    stdio: 'ignore',
    cwd: root,
    env: { ...process.env, WPRO_DAEMON_PORT: String(env.WEBCLI_DAEMON_PORT) },
  })
  child.unref()
  const deadline = Date.now() + DAEMON_START_TIMEOUT_MS
  while (Date.now() < deadline) {
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 100))
    if (await pingDaemon(options.baseUrl)) {
      return getWebcliStatus(options)
    }
  }
  throw new AppError(
    502,
    'WEBCLI_DAEMON_START_FAILED',
    `WebCLI 本地桥接服务启动超时（端口 ${env.WEBCLI_DAEMON_PORT}）`,
  )
}

/**
 * 请求 daemon 关闭自身；未运行时静默成功。
 *
 * @param options 可选覆盖项（测试用）
 * @returns 关闭后的桥接状态
 */
export async function stopWebcliDaemon(options: WebcliOptions = {}): Promise<WebcliStatus> {
  requireEnabled(options)
  try {
    await daemonFetch('/shutdown', { method: 'POST' }, DAEMON_STATUS_TIMEOUT_MS, options.baseUrl)
  } catch {
    // daemon 已停止或不可达时无需报错，状态查询会给出真实结果。
  }
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 150))
  return getWebcliStatus(options)
}

/**
 * 构造 daemon `/command` 请求体；补齐唯一 id、默认会话与超时。
 *
 * @param input 动作与动作专属字段
 * @returns 可直接 POST 给 daemon 的命令对象
 */
export function buildWebcliCommandBody(input: WebcliCommandInput): Record<string, unknown> {
  const timeout =
    typeof input.timeout === 'number' && input.timeout > 0
      ? Math.min(Math.round(input.timeout), 600)
      : DAEMON_COMMAND_DEFAULT_TIMEOUT_SECONDS
  const { action, session, timeout: _timeout, ...rest } = input
  return {
    ...rest,
    id: `hola_${process.pid}_${Date.now()}_${++commandCounter}`,
    action,
    session: typeof session === 'string' && session.trim() !== '' ? session.trim() : 'hola',
    timeout,
  }
}

/**
 * 向 WebCli_PRO daemon 转发一条浏览器命令。
 *
 * @param input 动作与动作专属字段
 * @param options 可选覆盖项（测试用）
 * @returns daemon 返回的 `{ ok, data, page }`
 * @throws {AppError} 部署未启用、daemon 不可达、超时或扩展返回业务错误时抛出
 */
export async function sendWebcliCommand(
  input: WebcliCommandInput,
  options: WebcliOptions = {},
): Promise<WebcliCommandResult> {
  requireEnabled(options)
  if (typeof input.action !== 'string' || input.action.trim() === '') {
    throw new AppError(400, 'WEBCLI_ACTION_REQUIRED', '缺少 WebCLI 动作名')
  }
  const body = buildWebcliCommandBody(input)
  const timeoutSeconds = body.timeout as number
  let response: Response
  try {
    response = await daemonFetch(
      '/command',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      Math.min((timeoutSeconds + 5) * 1000, 180_000),
      options.baseUrl,
    )
  } catch {
    throw new AppError(
      502,
      'WEBCLI_DAEMON_UNAVAILABLE',
      '无法连接 WebCLI 本地桥接服务，请先在设置中启动服务',
    )
  }
  let payload: DaemonCommandPayload
  try {
    payload = (await response.json()) as DaemonCommandPayload
  } catch {
    throw new AppError(502, 'WEBCLI_BAD_RESPONSE', 'WebCLI 服务返回了无法解析的响应')
  }
  if (payload.ok !== true) {
    const message = payload.error ?? 'WebCLI 命令执行失败'
    const hint = payload.errorHint ? `（${payload.errorHint}）` : ''
    throw new AppError(502, payload.errorCode ?? 'WEBCLI_COMMAND_FAILED', `${message}${hint}`)
  }
  return { ok: true, data: payload.data ?? null, page: payload.page ?? null }
}

/**
 * 读取扩展安装信息与安装步骤。
 *
 * @param options 可选覆盖项（测试用）
 * @returns 扩展源目录、安装目录与步骤说明
 */
export function getWebcliInstallInfo(options: WebcliOptions = {}): WebcliInstallInfo {
  const root = resolveWebcliRoot(options.root)
  const sourceDir = join(root, 'extension')
  const installDir = resolveExtensionInstallDir(options.installDir)
  const sourceExists = existsSync(sourceDir)
  return {
    enabled: isEnabled(options),
    extensionVersion: sourceExists ? readExtensionVersion(sourceDir) : null,
    sourceDir,
    installDir,
    sourceExists,
    installed: existsSync(join(installDir, 'manifest.json')),
    port: env.WEBCLI_DAEMON_PORT,
    chromeExtensionsUrl: CHROME_EXTENSIONS_URL,
    steps: [
      `打开 Chrome 扩展页（${CHROME_EXTENSIONS_URL}）并开启右上角「开发者模式」`,
      '点击「加载已解压的扩展程序」，选择下方扩展目录',
      '确认扩展显示为 WebCli_PRO 且已启用',
      '回到 Hola 点击「刷新状态」，看到「已连接」即可在对话中调用 WebCLI',
    ],
  }
}

/**
 * 把扩展复制到稳定的安装目录，供 Chrome「加载已解压的扩展程序」选择。
 *
 * @param options 可选覆盖项（测试用）
 * @returns 安装后的扩展信息
 * @throws {AppError} 部署未启用或扩展源目录缺失时抛出
 */
export async function installWebcliExtension(
  options: WebcliOptions = {},
): Promise<WebcliInstallInfo> {
  requireEnabled(options)
  const info = getWebcliInstallInfo(options)
  if (!info.sourceExists) {
    throw new AppError(500, 'WEBCLI_EXTENSION_MISSING', `未找到 Chrome 扩展目录：${info.sourceDir}`)
  }
  await rm(info.installDir, { recursive: true, force: true })
  await mkdir(dirname(info.installDir), { recursive: true })
  await cp(info.sourceDir, info.installDir, { recursive: true })
  return { ...info, installed: true }
}
