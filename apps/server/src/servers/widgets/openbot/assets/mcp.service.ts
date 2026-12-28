/**
 * @name mcp.service.ts
 * @description Server servers/widgets/openbot/assets/mcp.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, ne } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { mcpServers } from '@common/database/schema.js'
import { AppError, badRequest, conflict, notFound } from '@common/libs/app-error.js'
import type {
  CreateMcpServerSchema,
  ImportMcpServerSchema,
  UpdateMcpServerSchema,
} from '@widget/openbot/assets/assets.schemas.js'
import { checksumText, mcpServerNameTaken } from '@widget/openbot/assets/asset.revision.js'
import {
  assetRuntimeSurface,
  mcpRuntimeCapabilities,
} from '@widget/openbot/assets/asset.runtime.js'
import { fetchAssetSource, tryParseJson } from '@widget/openbot/assets/asset.source.js'
import {
  buildMcpRuntimeConfig,
  decryptMcpSecrets,
  encryptMcpSecrets,
  legacyMcpInput,
  normalizeMcpManifest,
  readMcpManifest,
  type McpManifest,
  type McpSecrets,
} from '@widget/openbot/assets/mcp.manifest.js'
import { writeMcpPatchForOwner } from '@widget/openbot/assets/mcp.patch.js'
import { probeMcpServerConfig } from '@widget/openbot/assets/mcp.probe.js'
import { invalidateAssetRuntimes } from '@widget/chat/chat.runtime.js'

type CreateInput = z.infer<typeof CreateMcpServerSchema>
type UpdateInput = z.infer<typeof UpdateMcpServerSchema>
type ImportInput = z.infer<typeof ImportMcpServerSchema>
type McpRow = typeof mcpServers.$inferSelect

const SENSITIVE_KEY = /KEY|PASSWORD|SECRET|TOKEN|AUTHORIZATION/i

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return value
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1))
  if (typeof value !== 'object' || value === null) return value
  const record: Record<string, unknown> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    record[key] = SENSITIVE_KEY.test(key) ? '••••••' : redactValue(raw, depth + 1)
  }
  return record
}

function publicMcp(row: McpRow) {
  const { secretsCipher, ...rest } = row
  const secrets = decryptMcpSecrets(secretsCipher)
  return {
    ...rest,
    transport: rest.transport === 'stdio' ? ('stdio' as const) : ('streamable-http' as const),
    config: rest.config === null ? null : (redactValue(rest.config) as Record<string, unknown>),
    hasSecrets: secretsCipher !== null && secretsCipher !== '',
    secretKeys: [
      ...Object.keys(secrets.env).map((key) => `env.${key}`),
      ...Object.keys(secrets.headers).map((key) => `header.${key}`),
    ],
  }
}

function manifestJson(manifest: McpManifest): Record<string, unknown> {
  return { ...manifest }
}

function manifestChecksum(manifest: McpManifest, secrets: McpSecrets): string {
  return checksumText(
    JSON.stringify({
      manifest,
      secretKeys: [...Object.keys(secrets.env), ...Object.keys(secrets.headers)],
    }),
  )
}

async function ownedServer(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(mcpServers)
    .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('MCP server not found', 'MCP_NOT_FOUND')
  }
  return row
}

async function assertNameFree(ownerId: string, name: string, exceptId?: string): Promise<void> {
  const conditions = [eq(mcpServers.ownerId, ownerId), eq(mcpServers.name, name)]
  if (exceptId !== undefined) {
    conditions.push(ne(mcpServers.id, exceptId))
  }
  const [row] = await db
    .select({ id: mcpServers.id })
    .from(mcpServers)
    .where(and(...conditions))
    .limit(1)
  if (row !== undefined) {
    throw conflict('同名 MCP 已存在', 'MCP_NAME_TAKEN')
  }
}

async function assertServerNameFree(
  ownerId: string,
  serverName: string,
  exceptId?: string,
): Promise<void> {
  if (await mcpServerNameTaken(ownerId, serverName, exceptId)) {
    throw conflict(`MCP serverName 已存在：${serverName}`, 'MCP_SERVER_NAME_TAKEN')
  }
}

async function syncPatchOrMarkFailed(ownerId: string, id: string): Promise<boolean> {
  if (assetRuntimeSurface() === 'cloud') {
    await db
      .update(mcpServers)
      .set({ syncedAt: new Date() })
      .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
    return true
  }
  try {
    await writeMcpPatchForOwner(ownerId)
    await db
      .update(mcpServers)
      .set({ syncedAt: new Date(), statusMessage: null })
      .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : 'MCP patch 生成失败'
    await db
      .update(mcpServers)
      .set({ status: 'failed', statusMessage: message, syncedAt: null })
      .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
    return false
  }
}

async function runProbe(ownerId: string, row: McpRow): Promise<McpRow> {
  const manifest = readMcpManifest(row)
  if (manifest === null) {
    throw badRequest('该 MCP 没有可探测的 manifest', 'MCP_MANIFEST_MISSING')
  }
  const secrets = decryptMcpSecrets(row.secretsCipher)
  await db
    .update(mcpServers)
    .set({ status: 'probing', statusMessage: null })
    .where(and(eq(mcpServers.id, row.id), eq(mcpServers.ownerId, ownerId)))
  const result = await probeMcpServerConfig(buildMcpRuntimeConfig(manifest, secrets))
  await db
    .update(mcpServers)
    .set({
      status: result.status,
      statusMessage: result.message,
      toolCount: result.toolCount,
      toolsCache: result.tools.map((tool) => ({ ...tool })),
      lastProbeAt: new Date(),
      runtimeCapabilities: mcpRuntimeCapabilities(assetRuntimeSurface(), manifest.transport),
    })
    .where(and(eq(mcpServers.id, row.id), eq(mcpServers.ownerId, ownerId)))
  return ownedServer(ownerId, row.id)
}

/** 列出当前用户的 MCP 服务器（敏感密钥永不明文返回）。 */
export async function listMcpServers(ownerId: string) {
  const rows = await db
    .select()
    .from(mcpServers)
    .where(eq(mcpServers.ownerId, ownerId))
    .orderBy(desc(mcpServers.updatedAt))
  return rows.map(publicMcp)
}

/** 兼容旧表单的手工新建 MCP；内部仍归一到 manifest 并生成运行时 patch。 */
export async function createMcpServer(ownerId: string, input: CreateInput) {
  await assertNameFree(ownerId, input.name)
  const surface = assetRuntimeSurface()
  const id = randomUUID()
  const now = new Date()
  const normalized = legacyMcpInput(input.name, input.transport, input.config, surface)
  const manifest = normalized?.manifest ?? null
  const secrets = normalized?.secrets ?? { env: {}, headers: {} }
  const serverName = manifest?.serverName ?? null
  if (serverName !== null) await assertServerNameFree(ownerId, serverName)
  await db.insert(mcpServers).values({
    id,
    ownerId,
    name: input.name,
    transport: input.transport,
    config: manifest === null ? input.config : manifestJson(manifest),
    enabled: input.enabled ?? true,
    serverName,
    description: manifest?.description ?? '',
    version: manifest?.version ?? '0.0.0',
    checksum: manifest === null ? null : manifestChecksum(manifest, secrets),
    manifest: manifest === null ? null : manifestJson(manifest),
    secretsCipher: encryptMcpSecrets(secrets),
    status: input.enabled === false ? 'disabled' : 'probing',
    statusMessage: null,
    toolCount: 0,
    toolsCache: null,
    runtimeCapabilities:
      manifest === null ? null : mcpRuntimeCapabilities(surface, manifest.transport),
    installedAt: now,
    syncedAt: null,
  })
  if (manifest !== null) await syncPatchOrMarkFailed(ownerId, id)
  invalidateAssetRuntimes(ownerId, 'mcp')
  return publicMcp(await ownedServer(ownerId, id))
}

/** 解析导入来源并创建真实 MCP：校验 manifest、落库、生成 patch 并探测。 */
export async function importMcpServer(ownerId: string, input: ImportInput) {
  const surface = assetRuntimeSurface()
  let rawManifest: unknown
  let sourceUrl: string | null = null
  if (input.source.kind === 'url') {
    const fetched = await fetchAssetSource(input.source.url, surface)
    sourceUrl = fetched.finalUrl
    const parsed = tryParseJson(fetched.text)
    if (parsed === undefined) {
      throw badRequest('MCP 导入地址内容不是合法 JSON', 'MCP_MANIFEST_INVALID')
    }
    rawManifest = parsed
  } else {
    rawManifest = input.source.manifest
  }
  const normalized = normalizeMcpManifest(rawManifest, surface)
  const { manifest, secrets, displayName } = normalized
  await assertNameFree(ownerId, displayName)
  await assertServerNameFree(ownerId, manifest.serverName)
  const id = randomUUID()
  const now = new Date()
  const enabled = input.enabled ?? true
  await db.insert(mcpServers).values({
    id,
    ownerId,
    name: displayName,
    transport: manifest.transport,
    config: manifestJson(manifest),
    enabled,
    serverName: manifest.serverName,
    description: manifest.description,
    version: manifest.version,
    sourceUrl,
    checksum: manifestChecksum(manifest, secrets),
    manifest: manifestJson(manifest),
    secretsCipher: encryptMcpSecrets(secrets),
    status: 'installing',
    statusMessage: null,
    toolCount: 0,
    toolsCache: null,
    runtimeCapabilities: mcpRuntimeCapabilities(surface, manifest.transport),
    installedAt: now,
    syncedAt: null,
  })
  let row = await ownedServer(ownerId, id)
  const synced = await syncPatchOrMarkFailed(ownerId, id)
  row = await ownedServer(ownerId, id)
  if (!synced) {
    invalidateAssetRuntimes(ownerId, 'mcp')
    return publicMcp(row)
  }
  if (enabled) {
    row = await runProbe(ownerId, row)
  } else {
    await db
      .update(mcpServers)
      .set({ status: 'disabled' })
      .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
  }
  invalidateAssetRuntimes(ownerId, 'mcp')
  return publicMcp(await ownedServer(ownerId, id))
}

/** 更新 MCP：支持启停、改名、替换 manifest/密钥，并同步 patch 与状态。 */
export async function updateMcpServer(ownerId: string, id: string, input: UpdateInput) {
  const existing = await ownedServer(ownerId, id)
  const surface = assetRuntimeSurface()
  if (input.name !== undefined) {
    await assertNameFree(ownerId, input.name, id)
  }
  const existingManifest = readMcpManifest(existing)
  const existingSecrets = decryptMcpSecrets(existing.secretsCipher)
  let manifest: McpManifest | null = existingManifest
  let secrets: McpSecrets = existingSecrets
  let displayName = input.name ?? existing.name
  let manifestChanged = false
  if (input.manifest !== undefined && input.manifest !== null) {
    const normalized = normalizeMcpManifest(input.manifest, surface)
    manifest = normalized.manifest
    displayName = input.name ?? normalized.displayName
    if (input.secrets !== undefined) {
      secrets = {
        env: { ...input.secrets.env },
        headers: { ...input.secrets.headers },
      }
    } else {
      secrets = {
        env: Object.fromEntries(
          manifest.envSecretKeys.map((key) => [key, existingSecrets.env[key] ?? '']),
        ),
        headers: Object.fromEntries(
          manifest.headerKeys.map((key) => [key, existingSecrets.headers[key] ?? '']),
        ),
      }
    }
    manifestChanged = true
  } else if (
    input.config !== undefined ||
    input.transport !== undefined ||
    input.serverName !== undefined ||
    input.description !== undefined ||
    input.version !== undefined
  ) {
    const mergedConfig =
      input.config === null
        ? {}
        : {
            ...(typeof existing.config === 'object' && existing.config !== null
              ? existing.config
              : {}),
            ...input.config,
          }
    const normalized = legacyMcpInput(
      displayName,
      input.transport ?? existing.transport,
      {
        ...mergedConfig,
        ...(input.serverName === undefined ? {} : { serverName: input.serverName }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.version === undefined ? {} : { version: input.version }),
      },
      surface,
    )
    if (normalized === null) {
      throw badRequest('MCP 配置不完整或格式不正确', 'MCP_MANIFEST_INVALID')
    }
    const sameServer = normalized.manifest.serverName === existingManifest?.serverName
    const preserveHeaders =
      sameServer && normalized.manifest.headerKeys.length === 0
        ? (existingManifest?.headerKeys ?? [])
        : normalized.manifest.headerKeys
    const preserveEnvSecrets =
      sameServer && normalized.manifest.envSecretKeys.length === 0
        ? (existingManifest?.envSecretKeys ?? [])
        : normalized.manifest.envSecretKeys
    manifest = {
      ...normalized.manifest,
      headerKeys: preserveHeaders,
      envSecretKeys: preserveEnvSecrets,
    }
    displayName = input.name ?? existing.name
    if (input.secrets !== undefined) {
      secrets = {
        env: { ...input.secrets.env },
        headers: { ...input.secrets.headers },
      }
    } else if (sameServer) {
      secrets = {
        env: { ...existingSecrets.env, ...normalized.secrets.env },
        headers: { ...existingSecrets.headers, ...normalized.secrets.headers },
      }
    } else {
      secrets = normalized.secrets
    }
    manifestChanged = true
  } else if (input.secrets !== undefined) {
    secrets = {
      env: { ...input.secrets.env },
      headers: { ...input.secrets.headers },
    }
    manifestChanged = true
  }
  if (manifest !== null) {
    if (input.name !== undefined || displayName !== existing.name) {
      await assertNameFree(ownerId, displayName, id)
    }
  }
  const nextServerName = manifest?.serverName ?? existing.serverName
  if (nextServerName !== null && nextServerName !== existing.serverName) {
    await assertServerNameFree(ownerId, nextServerName, id)
  }
  const nextEnabled = input.enabled ?? existing.enabled
  const nextTransport = manifest?.transport ?? existing.transport
  await db
    .update(mcpServers)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(displayName !== existing.name ? { name: displayName } : {}),
      ...(input.transport !== undefined || manifest !== null ? { transport: nextTransport } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(manifest !== null
        ? {
            config: manifestJson(manifest),
            manifest: manifestJson(manifest),
            serverName: manifest.serverName,
            description: manifest.description,
            version: manifest.version,
            checksum: manifestChecksum(manifest, secrets),
            secretsCipher: encryptMcpSecrets(secrets),
            runtimeCapabilities: mcpRuntimeCapabilities(surface, manifest.transport),
            ...(nextEnabled ? {} : { status: 'disabled', statusMessage: null }),
          }
        : {}),
    })
    .where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
  let row = await ownedServer(ownerId, id)
  const synced = await syncPatchOrMarkFailed(ownerId, id)
  row = await ownedServer(ownerId, id)
  const shouldProbe =
    synced && manifest !== null && nextEnabled && (manifestChanged || input.enabled === true)
  if (shouldProbe) {
    row = await runProbe(ownerId, row)
  }
  invalidateAssetRuntimes(ownerId, 'mcp')
  return publicMcp(await ownedServer(ownerId, row.id))
}

/** 删除 MCP 并重建 patch；清理失败时保留记录并标记 cleanup_failed。 */
export async function deleteMcpServer(ownerId: string, id: string): Promise<void> {
  const existing = await ownedServer(ownerId, id)
  await db.delete(mcpServers).where(and(eq(mcpServers.id, id), eq(mcpServers.ownerId, ownerId)))
  try {
    if (assetRuntimeSurface() === 'local') {
      await writeMcpPatchForOwner(ownerId)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'MCP patch 清理失败'
    await db.insert(mcpServers).values({
      ...existing,
      status: 'cleanup_failed',
      statusMessage: message,
      syncedAt: null,
    })
    throw new AppError(500, 'MCP_CLEANUP_FAILED', `MCP 清理失败：${message}`)
  } finally {
    invalidateAssetRuntimes(ownerId, 'mcp')
  }
}

/** 手动探测 MCP，更新连接状态与工具列表。 */
export async function probeMcpServer(ownerId: string, id: string) {
  const row = await ownedServer(ownerId, id)
  const probed = await runProbe(ownerId, row)
  return publicMcp(probed)
}

/** 重试 MCP：重新生成 patch 并执行探测。 */
export async function retryMcpServer(ownerId: string, id: string) {
  const existing = await ownedServer(ownerId, id)
  if (existing.enabled) {
    await syncPatchOrMarkFailed(ownerId, id)
  }
  const row = await ownedServer(ownerId, id)
  const probed = row.enabled ? await runProbe(ownerId, row) : row
  invalidateAssetRuntimes(ownerId, 'mcp')
  return publicMcp(await ownedServer(ownerId, probed.id))
}

/** 重新同步 MCP 到运行时 patch（云端执行一致性校验）。 */
export async function syncMcpServer(ownerId: string, id: string) {
  await ownedServer(ownerId, id)
  const synced = await syncPatchOrMarkFailed(ownerId, id)
  invalidateAssetRuntimes(ownerId, 'mcp')
  const row = await ownedServer(ownerId, id)
  if (!synced && row.status !== 'failed') {
    throw new AppError(400, 'MCP_SYNC_FAILED', row.statusMessage ?? 'MCP 同步失败')
  }
  return publicMcp(row)
}
