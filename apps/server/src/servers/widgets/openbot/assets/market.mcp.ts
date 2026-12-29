/**
 * @name market.mcp.ts
 * @description Official MCP Registry 搜索与条目转换：生成可一键导入的 MCP manifest。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError, badRequest } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'
import {
  assetRuntimeSurface,
  type AssetRuntimeSurface,
} from '@widget/openbot/assets/asset.runtime.js'
import { cachedMarketJson } from '@widget/openbot/assets/market.http.js'

/** 市场 MCP 条目：包含展示信息与生成好的导入 manifest。 */
export interface MarketMcpItem {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly version: string
  readonly serverName: string
  readonly transports: readonly string[]
  readonly installable: boolean
  readonly unsupportedReason: string | null
  readonly requiresConfig: boolean
  readonly requiredConfigKeys: readonly string[]
  readonly configHints: readonly string[]
  readonly manifest: Record<string, unknown> | null
  readonly repositoryUrl: string | null
  readonly websiteUrl: string | null
  readonly url: string
}

interface RegistrySearchResponse {
  readonly servers?: unknown
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function registryBase(): string {
  return env.ASSET_MARKET_MCP_REGISTRY_BASE_URL.replace(/\/+$/, '')
}

function deriveServerName(registryName: string): string {
  const last = registryName.includes('/')
    ? registryName.slice(registryName.lastIndexOf('/') + 1)
    : registryName
  const cleaned = last
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  if (cleaned !== '') return cleaned
  const fallback = registryName.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return fallback.slice(0, 32) || 'mcp'
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function collectTransports(server: Record<string, unknown>): string[] {
  const transports = new Set<string>()
  if (Array.isArray(server.remotes)) {
    for (const remote of server.remotes) {
      const record = asRecord(remote)
      if (typeof record?.type === 'string' && record.type !== '') transports.add(record.type)
    }
  }
  if (Array.isArray(server.packages)) {
    for (const pkg of server.packages) {
      const record = asRecord(pkg)
      const transport = asRecord(record?.transport)
      if (typeof transport?.type === 'string' && transport.type !== '')
        transports.add(transport.type)
      else if (record !== null && typeof record.registryType === 'string') transports.add('stdio')
    }
  }
  return [...transports]
}

function objectString(record: Record<string, unknown>, key: string): string | undefined {
  return typeof record[key] === 'string' && (record[key] as string).trim() !== ''
    ? (record[key] as string).trim()
    : undefined
}

function buildRemoteItem(
  server: Record<string, unknown>,
  name: string,
  displayName: string,
  description: string,
  version: string,
  serverName: string,
  transports: string[],
  repositoryUrl: string | null,
  websiteUrl: string | null,
  url: string,
): MarketMcpItem | null {
  if (!Array.isArray(server.remotes)) return null
  const remote = server.remotes
    .map((item) => asRecord(item))
    .find((item) => item?.type === 'streamable-http' && isHttpUrl(item.url))
  if (remote === undefined || remote === null) return null
  const headers: Record<string, string> = {}
  const requiredConfigKeys: string[] = []
  const configHints: string[] = []
  let requiresConfig = false
  if (Array.isArray(remote.headers)) {
    for (const raw of remote.headers) {
      const header = asRecord(raw)
      const headerName = header === null ? undefined : objectString(header, 'name')
      if (header === null || headerName === undefined) continue
      const rawValue = typeof header.value === 'string' ? header.value : ''
      const placeholder = /\{[^}]+\}/.test(rawValue)
      const usable = rawValue.trim() !== '' && !placeholder
      const isRequired = header.isRequired === true
      const isSecret = header.isSecret === true
      if (usable && !placeholder && !isRequired) {
        headers[headerName] = rawValue
        continue
      }
      if (usable && !placeholder && isRequired) {
        // 注册表给出的是可直接使用的默认值，不强制用户配置。
        headers[headerName] = rawValue
        continue
      }
      if (isRequired || isSecret || placeholder) {
        headers[headerName] = ''
        requiresConfig = true
        requiredConfigKeys.push(`headers.${headerName}`)
        const hint = objectString(header, 'description')
        configHints.push(`${headerName}: ${hint ?? '请填写该请求头'}`)
      }
    }
  }
  const manifest: Record<string, unknown> = {
    format: 'hola-mcp/v1',
    serverName,
    name: displayName,
    description,
    version,
    transport: 'streamable-http',
    url: remote.url,
    ...(Object.keys(headers).length === 0 ? {} : { headers }),
    toolCallTimeoutMs: 60_000,
  }
  return {
    id: name,
    name: displayName,
    description,
    version,
    serverName,
    transports,
    installable: true,
    unsupportedReason: null,
    requiresConfig,
    requiredConfigKeys,
    configHints,
    manifest,
    repositoryUrl,
    websiteUrl,
    url,
  }
}

function buildStdioItem(
  server: Record<string, unknown>,
  name: string,
  displayName: string,
  description: string,
  version: string,
  serverName: string,
  transports: string[],
  repositoryUrl: string | null,
  websiteUrl: string | null,
  url: string,
  surface: AssetRuntimeSurface,
): MarketMcpItem | null {
  if (!Array.isArray(server.packages)) return null
  const pkg = server.packages
    .map((item) => asRecord(item))
    .find((item) => {
      if (item === null || item.registryType !== 'npm') return false
      const transport = asRecord(item.transport)
      return transport === null || transport.type === undefined || transport.type === 'stdio'
    })
  if (pkg === undefined || pkg === null) return null
  const identifier = objectString(pkg, 'identifier')
  if (identifier === undefined) return null
  const pkgVersion = objectString(pkg, 'version')
  if (surface === 'cloud') {
    return {
      id: name,
      name: displayName,
      description,
      version,
      serverName,
      transports,
      installable: false,
      unsupportedReason: '云端不支持 stdio MCP，请使用桌面本地模式安装',
      requiresConfig: false,
      requiredConfigKeys: [],
      configHints: [],
      manifest: null,
      repositoryUrl,
      websiteUrl,
      url,
    }
  }
  const command = objectString(pkg, 'runtimeHint') ?? 'npx'
  const positionalArgs = (value: unknown): string[] =>
    Array.isArray(value)
      ? value
          .map((item) => asRecord(item))
          .filter(
            (item): item is Record<string, unknown> =>
              item !== null && item.type === 'positional' && typeof item.value === 'string',
          )
          .map((item) => item.value as string)
      : []
  const args = positionalArgs(pkg.runtimeArguments)
  if (command === 'npx' && !args.includes('-y') && !args.includes('--yes')) args.unshift('-y')
  args.push(pkgVersion === undefined ? identifier : `${identifier}@${pkgVersion}`)
  args.push(...positionalArgs(pkg.packageArguments))
  const env: Record<string, string> = {}
  const requiredConfigKeys: string[] = []
  const configHints: string[] = []
  let requiresConfig = false
  if (Array.isArray(pkg.environmentVariables)) {
    for (const raw of pkg.environmentVariables) {
      const variable = asRecord(raw)
      const envName = variable === null ? undefined : objectString(variable, 'name')
      if (variable === null || envName === undefined) continue
      const defaultValue =
        typeof variable.default === 'string'
          ? variable.default
          : typeof variable.value === 'string'
            ? variable.value
            : ''
      const isRequired = variable.isRequired === true
      const isSecret = variable.isSecret === true
      const missing = defaultValue === '' && (isRequired || isSecret)
      if (defaultValue !== '' || isRequired || isSecret) env[envName] = defaultValue
      if (missing) {
        requiresConfig = true
        requiredConfigKeys.push(`env.${envName}`)
        const hint = objectString(variable, 'description')
        configHints.push(`${envName}: ${hint ?? '请填写该环境变量'}`)
      }
    }
  }
  const manifest: Record<string, unknown> = {
    format: 'hola-mcp/v1',
    serverName,
    name: displayName,
    description,
    version,
    transport: 'stdio',
    command,
    args,
    env,
    toolCallTimeoutMs: 60_000,
  }
  return {
    id: name,
    name: displayName,
    description,
    version,
    serverName,
    transports,
    installable: true,
    unsupportedReason: null,
    requiresConfig,
    requiredConfigKeys,
    configHints,
    manifest,
    repositoryUrl,
    websiteUrl,
    url,
  }
}

/**
 * 将 Official MCP Registry 的单个 server 条目转换为市场条目与导入 manifest。
 *
 * @param raw 注册表 server 对象
 * @param surface 当前运行端（云端不支持 stdio 包）
 * @param base 注册表基地址，用于生成页面链接
 * @returns 规范化市场条目；缺少必要字段时返回 null
 */
export function buildMarketMcpItem(
  raw: unknown,
  surface: AssetRuntimeSurface = assetRuntimeSurface(),
  base: string = registryBase(),
): MarketMcpItem | null {
  const server = asRecord(raw)
  if (server === null) return null
  const name = objectString(server, 'name')
  if (name === undefined) return null
  const repository = asRecord(server.repository)
  const description = typeof server.description === 'string' ? server.description.trim() : ''
  const version =
    typeof server.version === 'string' && server.version.trim() !== ''
      ? server.version.trim()
      : '0.0.0'
  const displayName =
    typeof server.title === 'string' && server.title.trim() !== '' ? server.title.trim() : name
  const repositoryUrl = repository === null ? null : (objectString(repository, 'url') ?? null)
  const websiteUrl = objectString(server, 'websiteUrl') ?? null
  const serverName = deriveServerName(name)
  const transports = collectTransports(server)
  const pageUrl = `${base}/?q=${encodeURIComponent(name)}`
  const remote = buildRemoteItem(
    server,
    name,
    displayName,
    description,
    version,
    serverName,
    transports,
    repositoryUrl,
    websiteUrl,
    pageUrl,
  )
  if (remote !== null) return remote
  const stdio = buildStdioItem(
    server,
    name,
    displayName,
    description,
    version,
    serverName,
    transports,
    repositoryUrl,
    websiteUrl,
    pageUrl,
    surface,
  )
  if (stdio !== null) return stdio
  return {
    id: name,
    name: displayName,
    description,
    version,
    serverName,
    transports,
    installable: false,
    unsupportedReason:
      transports.length === 0
        ? '该服务未提供可导入的远程或 npm 传输方式'
        : `暂不支持该 MCP 的传输方式：${transports.join(', ')}`,
    requiresConfig: false,
    requiredConfigKeys: [],
    configHints: [],
    manifest: null,
    repositoryUrl,
    websiteUrl,
    url: pageUrl,
  }
}

/**
 * 搜索 Official MCP Registry 并转换为可导入条目。
 *
 * @param rawQuery 搜索关键字；为空时列出最新注册的服务
 * @param rawLimit 返回数量上限（1–30，默认 12）
 * @returns 规范化市场条目列表
 * @throws {AppError} 关键字过长或上游失败时抛出
 */
export async function searchMarketMcp(
  rawQuery: string,
  rawLimit?: number,
): Promise<MarketMcpItem[]> {
  const query = rawQuery.trim()
  if (query.length > 100) {
    throw badRequest('搜索关键字不能超过 100 个字符', 'MARKET_QUERY_TOO_LONG')
  }
  const limit = Math.min(30, Math.max(1, rawLimit ?? 12))
  const params = new URLSearchParams({ version: 'latest', limit: String(limit) })
  if (query !== '') params.set('search', query)
  const base = registryBase()
  const url = `${base}/v0.1/servers?${params.toString()}`
  const payload = await cachedMarketJson<RegistrySearchResponse>(url)
  if (!Array.isArray(payload.servers)) {
    throw new AppError(502, 'MARKET_UPSTREAM_FAILED', 'MCP Registry 返回了无法识别的数据')
  }
  const byName = new Map<string, { server: Record<string, unknown>; latest: boolean }>()
  for (const entry of payload.servers) {
    const record = asRecord(entry)
    const server = asRecord(record?.server)
    if (server === null) continue
    const name = objectString(server, 'name')
    if (name === undefined) continue
    const meta = asRecord(record?._meta)
    const official = asRecord(meta?.['io.modelcontextprotocol.registry/official'])
    const latest = official?.isLatest === true
    const existing = byName.get(name)
    if (existing === undefined || (latest && !existing.latest)) {
      byName.set(name, { server, latest })
    }
  }
  const surface = assetRuntimeSurface()
  const items: MarketMcpItem[] = []
  for (const { server } of byName.values()) {
    const item = buildMarketMcpItem(server, surface, base)
    if (item !== null) items.push(item)
  }
  return items
}
