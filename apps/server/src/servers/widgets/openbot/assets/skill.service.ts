/**
 * @name skill.service.ts
 * @description Server servers/widgets/openbot/assets/skill.service.ts 的领域服务实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, ne } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { skills } from '@common/database/schema.js'
import { badRequest, conflict, notFound } from '@common/libs/app-error.js'
import type {
  CreateSkillSchema,
  ImportSkillSchema,
  UpdateSkillSchema,
} from '@widget/openbot/assets/assets.schemas.js'
import { checksumText } from '@widget/openbot/assets/asset.revision.js'
import {
  assetRuntimeSurface,
  skillRuntimeCapabilities,
} from '@widget/openbot/assets/asset.runtime.js'
import { fetchAssetSource, tryParseJson } from '@widget/openbot/assets/asset.source.js'
import {
  normalizeSkillManifest,
  parseSkillMarkdown,
  readSkillManifest,
  type SkillManifest,
} from '@widget/openbot/assets/skill.manifest.js'
import {
  removeSkillFromRuntime,
  syncSkillToRuntime,
  verifyMaterializedSkill,
} from '@widget/openbot/assets/skill.sync.js'
import { invalidateAssetRuntimes } from '@widget/chat/chat.runtime.js'

type CreateInput = z.infer<typeof CreateSkillSchema>
type UpdateInput = z.infer<typeof UpdateSkillSchema>
type ImportInput = z.infer<typeof ImportSkillSchema>
type SkillRow = typeof skills.$inferSelect

function skillChecksum(manifest: SkillManifest): string {
  return checksumText(JSON.stringify({ content: manifest.content, files: manifest.files }))
}

function manifestToJson(manifest: SkillManifest): Record<string, unknown> {
  return { ...manifest }
}

async function ownedSkill(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(skills)
    .where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Skill not found', 'SKILL_NOT_FOUND')
  }
  return row
}

async function assertNameFree(ownerId: string, name: string, exceptId?: string): Promise<void> {
  const conditions = [eq(skills.ownerId, ownerId), eq(skills.name, name)]
  if (exceptId !== undefined) {
    conditions.push(ne(skills.id, exceptId))
  }
  const [row] = await db
    .select({ id: skills.id })
    .from(skills)
    .where(and(...conditions))
    .limit(1)
  if (row !== undefined) {
    throw conflict('同名 Skill 已存在', 'SKILL_NAME_TAKEN')
  }
}

async function applySyncResult(
  ownerId: string,
  row: SkillRow,
  manifest: SkillManifest | null,
): Promise<SkillRow> {
  const result = await syncSkillToRuntime(ownerId, {
    name: row.name,
    enabled: row.enabled,
    manifest: manifest === null ? null : manifestToJson(manifest),
  })
  await db
    .update(skills)
    .set({
      status: result.status,
      statusMessage: result.message,
      syncedAt: result.ok ? new Date() : null,
      ...(manifest === null
        ? {}
        : {
            checksum: result.checksum,
            runtimeCapabilities: skillRuntimeCapabilities(assetRuntimeSurface(), manifest.files),
          }),
    })
    .where(and(eq(skills.id, row.id), eq(skills.ownerId, ownerId)))
  return ownedSkill(ownerId, row.id)
}

/** 列出当前用户的全部 Skills（含状态与 manifest）。 */
export async function listSkills(ownerId: string) {
  return db.select().from(skills).where(eq(skills.ownerId, ownerId)).orderBy(desc(skills.updatedAt))
}

/** 兼容旧表单的手工新建 Skill（无 manifest，仅保存配置与启停）。 */
export async function createSkill(ownerId: string, input: CreateInput) {
  await assertNameFree(ownerId, input.name)
  const id = randomUUID()
  const now = new Date()
  await db.insert(skills).values({
    id,
    ownerId,
    name: input.name,
    source: input.source ?? 'local',
    config: input.config,
    enabled: input.enabled ?? true,
    status: input.enabled === false ? 'disabled' : 'installed',
    runtimeCapabilities: ['instructions'],
    installedAt: now,
  })
  return ownedSkill(ownerId, id)
}

/** 解析导入来源并创建真实 Skill：校验 manifest、落库并同步到当前运行端。 */
export async function importSkill(
  ownerId: string,
  input: ImportInput,
  overrides: { source?: 'local' | 'registry'; sourceUrl?: string | null } = {},
) {
  const surface = assetRuntimeSurface()
  let manifest: SkillManifest
  let sourceUrl: string | null = overrides.sourceUrl ?? null
  if (input.source.kind === 'url') {
    const fetched = await fetchAssetSource(input.source.url, surface)
    sourceUrl = fetched.finalUrl
    const parsed = tryParseJson(fetched.text)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      manifest = normalizeSkillManifest(parsed)
    } else {
      manifest = parseSkillMarkdown(fetched.text)
    }
  } else if (typeof input.source.content === 'string') {
    manifest = parseSkillMarkdown(input.source.content)
  } else if (input.source.manifest !== undefined) {
    manifest =
      typeof input.source.manifest === 'string'
        ? parseSkillMarkdown(input.source.manifest)
        : normalizeSkillManifest(input.source.manifest)
  } else {
    throw badRequest('请提供 SKILL.md 内容或 manifest', 'SKILL_IMPORT_EMPTY')
  }
  await assertNameFree(ownerId, manifest.name)
  const id = randomUUID()
  const now = new Date()
  const enabled = input.enabled ?? true
  const checksum = skillChecksum(manifest)
  await db.insert(skills).values({
    id,
    ownerId,
    name: manifest.name,
    source: overrides.source ?? 'local',
    config: null,
    enabled,
    description: manifest.description,
    version: manifest.version,
    sourceUrl,
    checksum,
    manifest: manifestToJson(manifest),
    status: 'installing',
    statusMessage: null,
    runtimeCapabilities: skillRuntimeCapabilities(surface, manifest.files),
    installedAt: now,
    syncedAt: null,
  })
  const created = await ownedSkill(ownerId, id)
  return applySyncResult(ownerId, created, manifest)
}

/** 更新 Skill：支持启停、改名、配置与 manifest 替换，并重新同步运行时文件。 */
export async function updateSkill(ownerId: string, id: string, input: UpdateInput) {
  const existing = await ownedSkill(ownerId, id)
  if (input.name !== undefined) {
    await assertNameFree(ownerId, input.name, id)
  }
  let manifest: SkillManifest | null = readSkillManifest(existing)
  let description = existing.description
  let version = existing.version
  let checksum = existing.checksum
  if (input.manifest !== undefined && input.manifest !== null) {
    manifest =
      typeof input.manifest === 'string'
        ? parseSkillMarkdown(input.manifest)
        : normalizeSkillManifest(input.manifest)
    description = manifest.description
    version = manifest.version
    checksum = skillChecksum(manifest)
    if (input.name === undefined && existing.name !== manifest.name) {
      await assertNameFree(ownerId, manifest.name, id)
    }
  }
  const nextName = input.name ?? manifest?.name ?? existing.name
  await db
    .update(skills)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.source !== undefined ? { source: input.source } : {}),
      ...(input.config !== undefined ? { config: input.config } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(manifest !== null
        ? {
            name: nextName,
            manifest: manifestToJson(manifest),
            description,
            version,
            checksum,
          }
        : {}),
    })
    .where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
  if (existing.name !== nextName) {
    await removeSkillFromRuntime(ownerId, existing.name).catch(() => undefined)
  }
  const updated = await ownedSkill(ownerId, id)
  const result = await applySyncResult(ownerId, updated, manifest)
  invalidateAssetRuntimes(ownerId, 'skill')
  return result
}

/** 删除 Skill 并清理运行时目录。 */
export async function deleteSkill(ownerId: string, id: string): Promise<void> {
  const existing = await ownedSkill(ownerId, id)
  await db.delete(skills).where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
  await removeSkillFromRuntime(ownerId, existing.name)
  invalidateAssetRuntimes(ownerId, 'skill')
}

/** 探测 Skill：校验 manifest 与当前运行端物化状态，并写回状态字段。 */
export async function probeSkill(ownerId: string, id: string) {
  const row = await ownedSkill(ownerId, id)
  const manifest = readSkillManifest(row)
  if (manifest === null) {
    throw badRequest('该 Skill 没有可探测的 manifest', 'SKILL_MANIFEST_MISSING')
  }
  const verified = await verifyMaterializedSkill(ownerId, {
    name: row.name,
    enabled: row.enabled,
    manifest: row.manifest,
  })
  const status = !row.enabled ? 'disabled' : verified.ok ? 'installed' : 'failed'
  await db
    .update(skills)
    .set({
      status,
      statusMessage: verified.message,
      runtimeCapabilities: skillRuntimeCapabilities(assetRuntimeSurface(), manifest.files),
      ...(verified.ok ? { syncedAt: new Date() } : {}),
    })
    .where(and(eq(skills.id, id), eq(skills.ownerId, ownerId)))
  return ownedSkill(ownerId, id)
}

/** 重新同步 Skill 到运行时目录并写回状态。 */
export async function syncSkill(ownerId: string, id: string) {
  const row = await ownedSkill(ownerId, id)
  const manifest = readSkillManifest(row)
  const updated = await applySyncResult(ownerId, row, manifest)
  invalidateAssetRuntimes(ownerId, 'skill')
  return updated
}
