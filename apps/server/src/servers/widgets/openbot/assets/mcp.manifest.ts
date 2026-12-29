/**
 * @name mcp.manifest.ts
 * @description MCP manifest 解析、transport 归一化、密钥拆分与运行时配置还原。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError, badRequest } from '@common/libs/app-error.js'
import { decryptSecret, encryptSecret } from '@common/libs/provider-cipher.js'
import type { AssetRuntimeSurface } from '@widget/openbot/assets/asset.runtime.js'
import { isPrivateHost } from '@widget/openbot/assets/asset.source.js'

export type McpTransport = 'stdio' | 'streamable-http'

export interface McpManifest {
  readonly format: 'hola-mcp/v1'
  readonly serverName: string
  readonly description: string
  readonly version: string
  readonly transport: McpTransport
  readonly command?: string
  readonly args: readonly string[]
  readonly env: Record<string, string>
  readonly envSecretKeys: readonly string[]
  readonly cwd?: string
  readonly url?: string
  readonly headerKeys: readonly string[]
  readonly toolCallTimeoutMs: number
}

export interface McpSecrets {
  readonly env: Record<string, string>
  readonly headers: Record<string, string>
}

export interface NormalizedMcpInput {
  readonly displayName: string
  readonly manifest: McpManifest
  readonly secrets: McpSecrets
}

export interface McpRuntimeConfig {
  readonly serverName: string
  readonly transport: McpTransport
  readonly command?: string
  readonly args: string[]
  readonly env: Record<string, string>
  readonly cwd?: string
  readonly url?: string
  readonly headers: Record<string, string>
  readonly toolCallTimeoutMs: number
}

const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const SECRET_KEY_PATTERN = /KEY|PASSWORD|SECRET|TOKEN/i

/** 判断 env 键是否为敏感密钥。 */
export function isSecretEnvKey(key: string): boolean {
  return SECRET_KEY_PATTERN.test(key)
}

function asStringRecord(value: unknown, field: string): Record<string, string> {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw badRequest(`${field} 必须是字符串键值对象`, 'MCP_MANIFEST_INVALID')
  }
  const record: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw !== 'string') {
      throw badRequest(`${field}.${key} 必须是字符串`, 'MCP_MANIFEST_INVALID')
    }
    record[key] = raw
  }
  return record
}

function asStringArray(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw badRequest(`${field} 必须是字符串数组`, 'MCP_MANIFEST_INVALID')
  }
  return value as string[]
}

function validateUrl(raw: string): string {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw badRequest('MCP url 不是合法地址', 'MCP_URL_INVALID')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw badRequest('MCP url 仅支持 http/https', 'MCP_URL_INVALID')
  }
  if (url.username !== '' || url.password !== '') {
    throw badRequest('MCP url 不能包含用户名或密码', 'MCP_URL_INVALID')
  }
  return url.toString()
}

function unwrapMcpServers(input: Record<string, unknown>): Record<string, unknown> {
  const servers = input.mcpServers
  if (servers === undefined) return input
  if (typeof servers !== 'object' || servers === null || Array.isArray(servers)) {
    throw badRequest('mcpServers 必须是对象', 'MCP_MANIFEST_INVALID')
  }
  const entries = Object.entries(servers as Record<string, unknown>)
  if (entries.length !== 1) {
    throw badRequest('每次只能导入一个 MCP 服务', 'MCP_SINGLE_SERVER_REQUIRED')
  }
  const [name, raw] = entries[0]!
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw badRequest('mcpServers 条目必须是对象', 'MCP_MANIFEST_INVALID')
  }
  return { ...(raw as Record<string, unknown>), serverName: name }
}

/**
 * 归一化 transport 取值；历史 http/sse 兼容映射为 streamable-http。
 *
 * @param raw 用户输入 transport
 * @returns stdio 或 streamable-http
 * @throws {AppError} 非法值时抛出 400
 */
export function normalizeMcpTransport(raw: unknown): McpTransport {
  if (raw === 'stdio') return 'stdio'
  if (raw === 'streamable-http' || raw === 'http' || raw === 'sse') return 'streamable-http'
  throw badRequest('MCP transport 仅支持 stdio 或 streamable-http', 'MCP_TRANSPORT_INVALID')
}

/**
 * 校验并规范化 MCP manifest 导入输入。
 *
 * @param input 用户粘贴/URL 拉取的 manifest JSON，兼容标准 mcpServers 单条配置
 * @param surface 当前运行端（云端拒绝 stdio）
 * @returns 展示名、规范化 manifest 与拆分后的敏感密钥
 * @throws {AppError} 字段缺失/非法或云端使用 stdio 时抛出
 */
export function normalizeMcpManifest(
  input: unknown,
  surface: AssetRuntimeSurface,
): NormalizedMcpInput {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw badRequest('MCP manifest 必须是 JSON 对象', 'MCP_MANIFEST_INVALID')
  }
  const record = unwrapMcpServers(input as Record<string, unknown>)
  const serverName = typeof record.serverName === 'string' ? record.serverName.trim() : ''
  if (!SERVER_NAME_PATTERN.test(serverName)) {
    throw badRequest('MCP serverName 必须匹配 [A-Za-z0-9_-]{1,32}', 'MCP_SERVER_NAME_INVALID')
  }
  const transport = normalizeMcpTransport(record.transport)
  if (surface === 'cloud' && transport === 'stdio') {
    throw new AppError(
      400,
      'TRANSPORT_UNSUPPORTED_ON_SURFACE',
      '云端不支持 stdio MCP，请在桌面本地模式使用',
    )
  }
  const displayNameRaw = typeof record.name === 'string' ? record.name.trim() : ''
  const displayName = (displayNameRaw === '' ? serverName : displayNameRaw).slice(0, 128)
  const description = typeof record.description === 'string' ? record.description.trim() : ''
  if (description.length > 500) {
    throw badRequest('MCP description 不能超过 500 个字符', 'MCP_DESCRIPTION_TOO_LONG')
  }
  const version =
    typeof record.version === 'string' && record.version.trim() !== ''
      ? record.version.trim().slice(0, 64)
      : '0.0.0'
  const timeoutRaw = record.toolCallTimeoutMs
  const toolCallTimeoutMs =
    typeof timeoutRaw === 'number' && Number.isFinite(timeoutRaw)
      ? Math.min(600_000, Math.max(1_000, Math.round(timeoutRaw)))
      : 60_000

  if (transport === 'stdio') {
    const command = typeof record.command === 'string' ? record.command.trim() : ''
    if (command === '') {
      throw badRequest('stdio MCP 缺少 command', 'MCP_COMMAND_REQUIRED')
    }
    const args = asStringArray(record.args, 'args')
    const env = asStringRecord(record.env, 'env')
    const cwd =
      typeof record.cwd === 'string' && record.cwd.trim() !== '' ? record.cwd.trim() : undefined
    const secretEnv: Record<string, string> = {}
    const plainEnv: Record<string, string> = {}
    for (const [key, value] of Object.entries(env)) {
      if (isSecretEnvKey(key)) secretEnv[key] = value
      else plainEnv[key] = value
    }
    const manifest: McpManifest = {
      format: 'hola-mcp/v1',
      serverName,
      description,
      version,
      transport,
      command,
      args,
      env: plainEnv,
      envSecretKeys: Object.keys(secretEnv),
      ...(cwd === undefined ? {} : { cwd }),
      headerKeys: [],
      toolCallTimeoutMs,
    }
    return {
      displayName,
      manifest,
      secrets: { env: secretEnv, headers: {} },
    }
  }

  const url = validateUrl(typeof record.url === 'string' ? record.url.trim() : '')
  if (surface === 'cloud' && isPrivateHost(new URL(url).hostname, surface)) {
    throw badRequest('云端 MCP 地址不能指向本机或内网', 'MCP_URL_FORBIDDEN')
  }
  const headers = asStringRecord(record.headers, 'headers')
  const manifest: McpManifest = {
    format: 'hola-mcp/v1',
    serverName,
    description,
    version,
    transport,
    args: [],
    env: {},
    envSecretKeys: [],
    url,
    headerKeys: Object.keys(headers),
    toolCallTimeoutMs,
  }
  return {
    displayName,
    manifest,
    secrets: { env: {}, headers },
  }
}

/**
 * 加密敏感密钥对象并返回可落库密文。
 *
 * @param secrets 拆分后的敏感 env/headers
 * @returns AES-256-GCM 密文；空对象返回 null
 */
export function encryptMcpSecrets(secrets: McpSecrets): string | null {
  if (Object.keys(secrets.env).length === 0 && Object.keys(secrets.headers).length === 0) {
    return null
  }
  return encryptSecret(JSON.stringify(secrets))
}

/**
 * 解密落库的敏感密钥对象。
 *
 * @param cipher 数据库中的 `secrets_cipher`
 * @returns 敏感密钥对象；无或解密失败时返回空对象
 */
export function decryptMcpSecrets(cipher: string | null | undefined): McpSecrets {
  if (cipher === null || cipher === undefined || cipher === '') {
    return { env: {}, headers: {} }
  }
  const plaintext = decryptSecret(cipher)
  if (plaintext === undefined) return { env: {}, headers: {} }
  try {
    const parsed = JSON.parse(plaintext) as Partial<McpSecrets>
    return {
      env: typeof parsed.env === 'object' && parsed.env !== null ? parsed.env : {},
      headers: typeof parsed.headers === 'object' && parsed.headers !== null ? parsed.headers : {},
    }
  } catch {
    return { env: {}, headers: {} }
  }
}

/**
 * 从数据库行读取 manifest 对象（兼容缺失或损坏值）。
 *
 * @param row 数据库行
 * @returns manifest 或 null
 */
export function readMcpManifest(row: { manifest?: unknown }): McpManifest | null {
  const raw = row.manifest
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  if (typeof record.serverName !== 'string' || typeof record.transport !== 'string') return null
  const transport = record.transport === 'streamable-http' ? 'streamable-http' : 'stdio'
  return {
    format: 'hola-mcp/v1',
    serverName: record.serverName,
    description: typeof record.description === 'string' ? record.description : '',
    version: typeof record.version === 'string' ? record.version : '0.0.0',
    transport,
    ...(typeof record.command === 'string' ? { command: record.command } : {}),
    args: Array.isArray(record.args) ? (record.args as string[]) : [],
    env:
      typeof record.env === 'object' && record.env !== null
        ? (record.env as Record<string, string>)
        : {},
    envSecretKeys: Array.isArray(record.envSecretKeys) ? (record.envSecretKeys as string[]) : [],
    ...(typeof record.cwd === 'string' ? { cwd: record.cwd } : {}),
    ...(typeof record.url === 'string' ? { url: record.url } : {}),
    headerKeys: Array.isArray(record.headerKeys) ? (record.headerKeys as string[]) : [],
    toolCallTimeoutMs:
      typeof record.toolCallTimeoutMs === 'number' ? record.toolCallTimeoutMs : 60_000,
  }
}

/**
 * 将 manifest 与解密后的密钥合并为探测/调用所需的完整配置。
 *
 * @param manifest 规范化 manifest
 * @param secrets 解密后的敏感密钥
 * @returns 完整运行时配置
 */
export function buildMcpRuntimeConfig(
  manifest: McpManifest,
  secrets: McpSecrets,
): McpRuntimeConfig {
  if (manifest.transport === 'streamable-http') {
    return {
      serverName: manifest.serverName,
      transport: manifest.transport,
      args: [],
      env: {},
      url: manifest.url ?? '',
      headers: { ...secrets.headers },
      toolCallTimeoutMs: manifest.toolCallTimeoutMs,
    }
  }
  return {
    serverName: manifest.serverName,
    transport: manifest.transport,
    command: manifest.command ?? '',
    args: [...manifest.args],
    env: { ...manifest.env, ...secrets.env },
    ...(manifest.cwd === undefined ? {} : { cwd: manifest.cwd }),
    headers: {},
    toolCallTimeoutMs: manifest.toolCallTimeoutMs,
  }
}

/**
 * 从历史 config JSON 生成规范化 manifest（兼容旧 CRUD 创建的数据）。
 *
 * @param name 展示名
 * @param transport 旧 transport 值（已归一化）
 * @param config 历史 config JSON
 * @param surface 当前运行端
 * @returns 规范化结果；配置无法通过校验时返回 null
 */
export function legacyMcpInput(
  name: string,
  transport: McpTransport,
  config: Record<string, unknown> | null | undefined,
  surface: AssetRuntimeSurface,
): NormalizedMcpInput | null {
  if (config === null || config === undefined) return null
  const serverNameRaw = typeof config.serverName === 'string' ? config.serverName : ''
  const fallbackName = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  const input = {
    ...config,
    serverName: serverNameRaw !== '' ? serverNameRaw : fallbackName || undefined,
    transport,
  }
  try {
    return normalizeMcpManifest(input, surface)
  } catch {
    return null
  }
}
