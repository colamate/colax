/**
 * @name asset.revision.ts
 * @description 资产版本计算：以用户 Skills / MCP 的稳定字段哈希作为缓存与运行时失效键。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { createHash } from 'node:crypto'

import { and, eq } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { mcpServers, skills } from '@common/database/schema.js'

function stableTime(value: Date | null | undefined): number {
  return value instanceof Date ? value.getTime() : 0
}

/**
 * 计算当前用户资产版本字符串。
 * 纳入启停、内容校验和、manifest 与更新时间，删除行会改变结果，无需额外版本表。
 *
 * @param ownerId 资产归属用户
 * @returns 16 位十六进制版本摘要
 */
export async function getAssetRevision(ownerId: string): Promise<string> {
  const [skillRows, mcpRows] = await Promise.all([
    db
      .select({
        id: skills.id,
        name: skills.name,
        enabled: skills.enabled,
        checksum: skills.checksum,
        manifest: skills.manifest,
        updatedAt: skills.updatedAt,
      })
      .from(skills)
      .where(eq(skills.ownerId, ownerId)),
    db
      .select({
        id: mcpServers.id,
        name: mcpServers.name,
        enabled: mcpServers.enabled,
        manifest: mcpServers.manifest,
        checksum: mcpServers.checksum,
        updatedAt: mcpServers.updatedAt,
      })
      .from(mcpServers)
      .where(eq(mcpServers.ownerId, ownerId)),
  ])
  const snapshot = {
    skills: skillRows
      .map((row) => ({
        id: row.id,
        name: row.name,
        enabled: row.enabled,
        checksum: row.checksum,
        manifest: row.manifest,
        updatedAt: stableTime(row.updatedAt),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    mcp: mcpRows
      .map((row) => ({
        id: row.id,
        name: row.name,
        enabled: row.enabled,
        checksum: row.checksum,
        manifest: row.manifest,
        updatedAt: stableTime(row.updatedAt),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  }
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex').slice(0, 16)
}

/**
 * 计算文本内容的 SHA-256 十六进制摘要。
 *
 * @param content 待摘要文本
 * @returns 64 位十六进制字符串
 */
export function checksumText(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

/**
 * 查询当前用户下指定 serverName 的 MCP 是否已被占用（排除自身）。
 *
 * @param ownerId 资产归属用户
 * @param serverName MCP 工具命名空间
 * @param exceptId 更新时排除的资产 id
 * @returns 是否冲突
 */
export async function mcpServerNameTaken(
  ownerId: string,
  serverName: string,
  exceptId?: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: mcpServers.id, serverName: mcpServers.serverName })
    .from(mcpServers)
    .where(and(eq(mcpServers.ownerId, ownerId), eq(mcpServers.serverName, serverName)))
  return rows.some((row) => row.id !== exceptId)
}
