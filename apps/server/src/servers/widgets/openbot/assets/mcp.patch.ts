/**
 * @name mcp.patch.ts
 * @description 生成每用户 DSH MCP patch 与运行时密钥环境变量。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { desc, eq } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { mcpServers } from '@common/database/schema.js'
import { ensureUserDshHome } from '@widget/host/host.service.js'
import { assetRuntimeSurface } from '@widget/openbot/assets/asset.runtime.js'
import {
  decryptMcpSecrets,
  readMcpManifest,
  type McpManifest,
  type McpSecrets,
} from '@widget/openbot/assets/mcp.manifest.js'

const PATCH_FILE_NAME = 'assets.mcp.patch.yml'

function sanitizeEnvPart(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9]/g, '_').toUpperCase()
  return cleaned.slice(0, 24) || 'X'
}

/**
 * 计算密钥对应的进程环境变量名；同一 server/kind/key 始终得到同一名称。
 *
 * @param serverName MCP 命名空间
 * @param kind env 或 header
 * @param key 键名
 * @returns 全大写环境变量名
 */
export function mcpSecretEnvName(serverName: string, kind: 'env' | 'header', key: string): string {
  const hash = createHash('sha256').update(`${serverName}:${kind}:${key}`).digest('hex').slice(0, 8)
  return `COLAX_MCP_${sanitizeEnvPart(serverName)}_${kind.toUpperCase()}_${sanitizeEnvPart(key)}_${hash}`
}

function quote(value: string): string {
  return JSON.stringify(value)
}

function indent(lines: readonly string[], level: number): string {
  const prefix = '  '.repeat(level)
  return lines.map((line) => `${prefix}${line}`).join('\n')
}

function buildServerEntry(manifest: McpManifest, secrets: McpSecrets): string[] {
  const lines: string[] = [
    `- id: colax-mcp-${manifest.serverName}`,
    `  name: '@deepseek-ai/dsh-mcp-client'`,
    `  config:`,
    `    serverName: ${quote(manifest.serverName)}`,
    `    transport: ${manifest.transport}`,
    `    toolCallTimeoutMs: ${manifest.toolCallTimeoutMs}`,
  ]
  if (manifest.transport === 'stdio') {
    lines.push(`    command: ${quote(manifest.command ?? '')}`)
    lines.push(`    args: ${JSON.stringify(manifest.args)}`)
    lines.push(
      `    cwd: ${manifest.cwd === undefined ? '!!js process.cwd()' : quote(manifest.cwd)}`,
    )
    const envEntries = Object.entries(manifest.env)
    const secretEnvKeys = manifest.envSecretKeys.filter((key) => key in secrets.env)
    if (envEntries.length === 0 && secretEnvKeys.length === 0) {
      lines.push('    env: {}')
    } else {
      lines.push('    env:')
      for (const [key, value] of envEntries) {
        lines.push(`      ${quote(key)}: ${quote(value)}`)
      }
      for (const key of secretEnvKeys) {
        lines.push(
          `      ${quote(key)}: !!js process.env.${mcpSecretEnvName(manifest.serverName, 'env', key)}`,
        )
      }
    }
    lines.push('    headers: {}')
    return lines
  }
  lines.push(`    url: ${quote(manifest.url ?? '')}`)
  const headerKeys = manifest.headerKeys.filter((key) => key in secrets.headers)
  if (headerKeys.length === 0) {
    lines.push('    headers: {}')
  } else {
    lines.push('    headers:')
    for (const key of headerKeys) {
      lines.push(
        `      ${quote(key)}: !!js process.env.${mcpSecretEnvName(manifest.serverName, 'header', key)}`,
      )
    }
  }
  return lines
}

/**
 * 生成 DSH `--patch` 覆盖内容；无启用服务器时返回空字符串。
 *
 * @param entries 已归一化的启用 MCP 清单
 * @returns YAML 文本（以 insert 段开头）
 */
export function buildMcpPatchYaml(
  entries: readonly { manifest: McpManifest; secrets: McpSecrets }[],
): string {
  if (entries.length === 0) return ''
  const body: string[] = []
  for (const entry of entries) {
    body.push(...buildServerEntry(entry.manifest, entry.secrets))
  }
  return `# 由 Hola 资产管理自动生成；修改资产配置后会重新生成\n- insert:\n${indent(body, 2)}\n`
}

async function enabledEntries(
  ownerId: string,
): Promise<Array<{ manifest: McpManifest; secrets: McpSecrets }>> {
  const rows = await db
    .select()
    .from(mcpServers)
    .where(eq(mcpServers.ownerId, ownerId))
    .orderBy(desc(mcpServers.updatedAt))
  const entries: Array<{ manifest: McpManifest; secrets: McpSecrets }> = []
  for (const row of rows) {
    if (!row.enabled) continue
    const manifest = readMcpManifest(row)
    if (manifest === null) continue
    entries.push({ manifest, secrets: decryptMcpSecrets(row.secretsCipher) })
  }
  return entries
}

/**
 * 为当前用户生成并原子写入 `<DSH_HOME>/assets.mcp.patch.yml`。
 * 云端运行端不落盘，直接返回 undefined。
 *
 * @param ownerId 用户 id
 * @returns patch 文件路径；无启用项或云端返回 undefined
 * @sideEffect 写/删除文件系统
 */
export async function writeMcpPatchForOwner(ownerId: string): Promise<string | undefined> {
  if (assetRuntimeSurface() === 'cloud') return undefined
  const entries = await enabledEntries(ownerId)
  const home = await ensureUserDshHome(ownerId)
  const target = join(home, PATCH_FILE_NAME)
  const yaml = buildMcpPatchYaml(entries)
  if (yaml === '') {
    await rm(target, { force: true })
    return undefined
  }
  const temp = `${target}.${Date.now()}.tmp`
  await mkdir(home, { recursive: true })
  await writeFile(temp, yaml, 'utf8')
  await rename(temp, target)
  return target
}

/**
 * 构建启动 DSH 子进程时注入的 MCP 密钥环境变量。
 * 只解密启用服务器的敏感值；每次启动重新计算，避免把密钥写进 patch 文件。
 *
 * @param ownerId 用户 id
 * @returns 环境变量名到明文密钥的映射
 */
export async function buildMcpRuntimeEnv(ownerId: string): Promise<Record<string, string>> {
  const entries = await enabledEntries(ownerId)
  const env: Record<string, string> = {}
  for (const { manifest, secrets } of entries) {
    for (const key of manifest.envSecretKeys) {
      const value = secrets.env[key]
      if (value !== undefined) {
        env[mcpSecretEnvName(manifest.serverName, 'env', key)] = value
      }
    }
    for (const key of manifest.headerKeys) {
      const value = secrets.headers[key]
      if (value !== undefined) {
        env[mcpSecretEnvName(manifest.serverName, 'header', key)] = value
      }
    }
  }
  return env
}
