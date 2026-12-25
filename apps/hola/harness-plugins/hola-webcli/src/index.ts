/**
 * @name index.ts
 * @description Host half of Hola WebCLI integration: exposes WebCli_PRO browser tools to the chat agent.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Host half of Hola WebCLI integration.
 *
 * The WebCli_PRO Chrome extension connects out to a local daemon on
 * `127.0.0.1:19825`; this plugin registers model-facing tools that talk to
 * that daemon directly, so Hola's chat agent can drive the user's logged-in
 * Chrome without going through the Server HTTP layer.
 */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** Plugin label for diagnostics. */
export const name = 'hola-webcli'

/** Required service: the scoped tool registry. */
export const inject = ['tools']

/** Minimal tool definition accepted by `ctx.tools.register` (raw JSON Schema form). */
export interface WebcliToolDefinition {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: {
    readonly schema: Record<string, unknown>
    readonly render: (args: unknown, value: unknown) => Array<{ type: 'text'; text: string }>
  }
  execute(args: unknown, exec: { signal?: AbortSignal }): Promise<string>
}

/** Minimal Cordis context surface used by this plugin. */
export interface WebcliPluginContext {
  readonly tools: {
    register(definition: WebcliToolDefinition): () => void
  }
}

/** Injectable dependencies for tests. */
export interface WebcliToolOptions {
  readonly baseUrl?: string
  readonly root?: string
  readonly fetchImpl?: typeof fetch
  readonly runCli?: (args: readonly string[], signal?: AbortSignal) => Promise<string>
}

const DEFAULT_DAEMON_PORT = '19825'
const DEFAULT_SESSION = 'hola'
const COMMAND_TIMEOUT_SECONDS = 120

/** Resolve the WebCli_PRO package root from env or the workspace tree. */
export function resolveWebcliRoot(override?: string): string {
  if (override !== undefined && override !== '') return resolve(override)
  const configured = process.env.WEBCLI_PRO_ROOT
  if (configured !== undefined && configured !== '') return resolve(configured)
  const runtimeRoot = process.env.COLAX_RUNTIME_ROOT
  if (runtimeRoot !== undefined && runtimeRoot !== '') {
    const candidate = join(runtimeRoot, 'chrome-plugin', 'webcli')
    if (existsSync(candidate)) return candidate
  }
  let directory = process.cwd()
  for (let depth = 0; depth < 12; depth += 1) {
    const candidate = join(directory, 'packages', 'chrome-plugin', 'webcli')
    if (existsSync(candidate)) return candidate
    const parent = dirname(directory)
    if (parent === directory) break
    directory = parent
  }
  return join(process.cwd(), 'packages', 'chrome-plugin', 'webcli')
}

/** Resolve the local daemon base URL. */
export function resolveDaemonBaseUrl(override?: string): string {
  if (override !== undefined && override !== '') return override.replace(/\/+$/, '')
  const configured = process.env.WEBCLI_DAEMON_URL
  if (configured !== undefined && configured !== '') return configured.replace(/\/+$/, '')
  const port =
    process.env.WPRO_DAEMON_PORT ?? process.env.OPENCLI_DAEMON_PORT ?? DEFAULT_DAEMON_PORT
  return `http://127.0.0.1:${port}`
}

function textOutput(value: string): Array<{ type: 'text'; text: string }> {
  return [{ type: 'text', text: value }]
}

function stringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

async function daemonRequest(
  baseUrl: string,
  path: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('X-OpenCLI', '1')
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const combined = signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal])
  return fetchImpl(`${baseUrl}${path}`, { ...init, headers, signal: combined })
}

/**
 * Build the WebCLI tool definitions. Exported separately so tests can exercise
 * the tool bodies without booting a Cordis context.
 */
export function createWebcliTools(options: WebcliToolOptions = {}): WebcliToolDefinition[] {
  const baseUrl = resolveDaemonBaseUrl(options.baseUrl)
  const fetchImpl = options.fetchImpl ?? fetch
  const root = resolveWebcliRoot(options.root)

  const runCli =
    options.runCli ??
    (async (args: readonly string[], signal?: AbortSignal): Promise<string> => {
      const entry = join(root, 'bin', 'wpro.js')
      if (!existsSync(entry)) {
        throw new Error(`未找到 WebCLI CLI 入口：${entry}`)
      }
      const { stdout } = await execFileAsync(process.execPath, [entry, ...args], {
        timeout: COMMAND_TIMEOUT_SECONDS * 1000,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env },
        ...(signal === undefined ? {} : { signal }),
      })
      return stdout
    })

  const statusTool: WebcliToolDefinition = {
    name: 'webcli_status',
    description:
      'Check whether the local WebCli_PRO Chrome extension bridge is running and connected. Call this before using webcli_command or webcli_cli.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => textOutput(String(value)),
    },
    async execute(_args, exec) {
      try {
        const response = await daemonRequest(
          baseUrl,
          '/status',
          { method: 'GET' },
          2000,
          fetchImpl,
          exec.signal,
        )
        if (!response.ok) {
          return stringify({
            ok: false,
            daemonRunning: true,
            extensionConnected: false,
            error: `WebCLI daemon 返回 HTTP ${response.status}`,
          })
        }
        const payload = (await response.json()) as Record<string, unknown>
        return stringify({
          ok: payload.extensionConnected === true,
          daemonRunning: true,
          extensionConnected: payload.extensionConnected === true,
          extensionVersion: payload.extensionVersion ?? null,
          contextId: payload.contextId ?? null,
          profiles: payload.profiles ?? [],
          port: payload.port ?? null,
        })
      } catch (error) {
        return stringify({
          ok: false,
          daemonRunning: false,
          extensionConnected: false,
          error: `WebCLI 本地桥接服务未启动或不可达：${error instanceof Error ? error.message : String(error)}`,
        })
      }
    },
  }

  const commandTool: WebcliToolDefinition = {
    name: 'webcli_command',
    description:
      "Send one raw WebCli_PRO extension action to the user's real logged-in Chrome. Common actions: navigate {url}, exec {code}, tabs {op: list|new|select|close}, screenshot {format?, fullPage?}, cookies {url?|domain?}, insert-text {text}, cdp {cdpMethod, cdpParams?}, close-window. Reuse the same session name for a workflow and close it when done.",
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description:
            'Extension action name, e.g. navigate, exec, tabs, screenshot, cookies, insert-text, cdp, close-window, bind, frames, network-capture-start, network-capture-read, wait-download, set-file-input.',
        },
        session: {
          type: 'string',
          description: `Browser session name; defaults to "${DEFAULT_SESSION}". Reuse it across steps of one workflow.`,
        },
        params: {
          type: 'object',
          additionalProperties: true,
          description:
            'Action-specific fields, e.g. { "url": "https://example.com" } for navigate or { "code": "document.title" } for exec.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => textOutput(String(value)),
    },
    async execute(rawArgs, exec) {
      const args = (rawArgs ?? {}) as {
        action?: unknown
        session?: unknown
        params?: unknown
      }
      if (typeof args.action !== 'string' || args.action.trim() === '') {
        throw new Error('webcli_command 需要非空的 action')
      }
      const params =
        typeof args.params === 'object' && args.params !== null
          ? (args.params as Record<string, unknown>)
          : {}
      const body = {
        ...params,
        id: `hola_agent_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        action: args.action.trim(),
        session:
          typeof args.session === 'string' && args.session.trim() !== ''
            ? args.session.trim()
            : DEFAULT_SESSION,
        timeout: COMMAND_TIMEOUT_SECONDS,
      }
      let response: Response
      try {
        response = await daemonRequest(
          baseUrl,
          '/command',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
          (COMMAND_TIMEOUT_SECONDS + 5) * 1000,
          fetchImpl,
          exec.signal,
        )
      } catch {
        throw new Error('无法连接 WebCLI 本地桥接服务，请先在 Hola 设置 → 浏览器扩展中启动服务')
      }
      const payload = (await response.json()) as {
        ok?: boolean
        data?: unknown
        page?: string
        error?: string
        errorHint?: string
      }
      if (payload.ok !== true) {
        const hint = payload.errorHint ? `（${payload.errorHint}）` : ''
        throw new Error(`${payload.error ?? 'WebCLI 命令执行失败'}${hint}`)
      }
      return stringify({ ok: true, data: payload.data ?? null, page: payload.page ?? null })
    },
  }

  const cliTool: WebcliToolDefinition = {
    name: 'webcli_cli',
    description:
      'Run the WebCli_PRO `wpro` CLI with JSON output. Use this for high-level browser actions (open/state/click/fill-form/extract/screenshot) and built-in site adapters (baidu search/hot, qqdocs status/list/read/create/append/search, xiaohongshu search/note). Pass args without the leading binary, e.g. ["browser","open","https://example.com","--json"] or ["baidu","search","关键词","--limit","5","--json"].',
    parameters: {
      type: 'object',
      properties: {
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'Arguments passed to wpro, e.g. ["browser","state","--json"].',
        },
      },
      required: ['args'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => textOutput(String(value)),
    },
    async execute(rawArgs, exec) {
      const args = (rawArgs ?? {}) as { args?: unknown }
      if (!Array.isArray(args.args) || args.args.some((item) => typeof item !== 'string')) {
        throw new Error('webcli_cli 需要字符串数组 args')
      }
      try {
        const stdout = await runCli(args.args as string[], exec.signal)
        return stdout.trim() === '' ? stringify({ ok: true, stdout: '' }) : stdout
      } catch (error) {
        const failure = error as { stdout?: string; stderr?: string; message?: string }
        const detail = [failure.stderr, failure.stdout, failure.message]
          .filter((item) => typeof item === 'string' && item.trim() !== '')
          .join('\n')
        throw new Error(`WebCLI CLI 执行失败：${detail || '未知错误'}`, { cause: error })
      }
    },
  }

  return [statusTool, commandTool, cliTool]
}

/** Register WebCLI tools on the Cordis tool registry. */
export function apply(ctx: WebcliPluginContext): void {
  for (const tool of createWebcliTools()) {
    ctx.tools.register(tool)
  }
}
