/**
 * @name hub.service.ts
 * @description Hub 资产目录、发布、审核、版本与下架的核心业务。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq, like, or, sql } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { hubAssetReviews, hubAssets, hubAssetVersions } from '@common/database/schema.js'
import { badRequest, conflict, forbidden, notFound } from '@common/libs/app-error.js'
import { writeHubAudit } from '@widget/hub/hub.audit.js'
import type {
  CreateHubAssetSchema,
  HubAssetQuerySchema,
  ReviewHubAssetSchema,
  UpdateHubAssetSchema,
} from '@widget/hub/hub.schemas.js'
import {
  assertSafeHubUrl,
  compareSemver,
  isValidAssetName,
  sanitizeManifest,
  validateHubManifest,
} from '@widget/hub/hub.validation.js'

type CreateInput = z.infer<typeof CreateHubAssetSchema>
type UpdateInput = z.infer<typeof UpdateHubAssetSchema>
type ListInput = z.infer<typeof HubAssetQuerySchema>
type ReviewInput = z.infer<typeof ReviewHubAssetSchema>

/** 统一 404 口径：他人未发布草稿与不存在的资产不可区分。 */
const assetNotFound = () => notFound('Hub 资产不存在或无权查看', 'HUB_ASSET_NOT_FOUND')

function publicAsset(
  row: typeof hubAssets.$inferSelect,
  versions?: Array<typeof hubAssetVersions.$inferSelect>,
) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    displayName: row.displayName,
    description: row.description,
    category: row.category,
    tags: row.tags,
    version: row.version,
    manifest: sanitizeManifest(row.manifest),
    sourceUrl: row.sourceUrl,
    checksum: row.checksum,
    capabilities: row.capabilities,
    surface: row.surface,
    verificationLevel: row.verificationLevel,
    status: row.status,
    reviewNote: row.reviewNote,
    installCount: row.installCount,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    authorId: row.authorId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(versions === undefined
      ? {}
      : {
          versions: versions.map((item) => ({
            id: item.id,
            version: item.version,
            checksum: item.checksum,
            changelog: item.changelog,
            publishedAt: item.publishedAt?.toISOString() ?? null,
            createdAt: item.createdAt.toISOString(),
          })),
        }),
  }
}

/** 发布时把 Skill 资产补齐为可导入的 SKILL.md 结构，避免安装阶段因内容格式失败。 */
function normalizeManifestForKind(
  kind: 'agent' | 'skill' | 'mcp' | 'template',
  name: string,
  description: string,
  manifest: Record<string, unknown>,
): Record<string, unknown> {
  if (kind !== 'skill') return manifest
  const skillName = name
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  const safeDescription = (description || skillName).replace(/\s+/g, ' ').trim()
  if (typeof manifest.content === 'string' && manifest.content.trim() !== '') return manifest
  const instructions = typeof manifest.instructions === 'string' ? manifest.instructions : ''
  return {
    ...manifest,
    name: skillName,
    description: safeDescription,
    content: `---\nname: ${skillName}\ndescription: ${safeDescription}\n---\n\n${instructions}`,
  }
}

async function ownedAsset(authorId: string, assetId: string) {
  const [row] = await db
    .select()
    .from(hubAssets)
    .where(and(eq(hubAssets.id, assetId), eq(hubAssets.authorId, authorId)))
    .limit(1)
  if (row === undefined) throw assetNotFound()
  return row
}

async function createVersion(
  assetId: string,
  version: string,
  manifest: Record<string, unknown>,
  checksum: string | null,
  changelog: string | null,
  publishedAt: Date | null,
): Promise<string> {
  const id = randomUUID()
  await db.insert(hubAssetVersions).values({
    id,
    assetId,
    version,
    manifest,
    checksum,
    changelog,
    publishedAt,
  })
  return id
}

/** 目录检索：匿名只可读 published，登录用户带 `mine=1` 查看自有草稿与被驳回资产。 */
export async function listHubAssets(input: ListInput, viewerId?: string) {
  const conditions = []
  if (input.mine === '1') {
    if (viewerId === undefined) throw badRequest('查看我的发布需要先登录', 'UNAUTHORIZED')
    conditions.push(eq(hubAssets.authorId, viewerId))
  } else {
    conditions.push(eq(hubAssets.status, 'published'))
  }
  if (input.kind !== undefined) conditions.push(eq(hubAssets.kind, input.kind))
  if (input.category !== undefined) conditions.push(eq(hubAssets.category, input.category))
  if (input.surface !== undefined) conditions.push(eq(hubAssets.surface, input.surface))
  if (input.tag !== undefined) {
    conditions.push(sql`${hubAssets.tags} LIKE ${`%"${input.tag}"%`}`)
  }
  if (input.q !== undefined && input.q !== '') {
    const term = `%${input.q}%`
    conditions.push(
      or(
        like(hubAssets.name, term),
        like(hubAssets.displayName, term),
        like(hubAssets.description, term),
      ),
    )
  }
  const where = and(...conditions)
  const orderBy =
    input.sort === 'installs'
      ? [desc(hubAssets.installCount), desc(hubAssets.updatedAt)]
      : input.sort === 'name'
        ? [asc(hubAssets.displayName)]
        : [desc(hubAssets.updatedAt), asc(hubAssets.id)]
  const [rows, counted] = await Promise.all([
    db
      .select()
      .from(hubAssets)
      .where(where)
      .orderBy(...orderBy)
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db
      .select({ value: sql<number>`count(*)` })
      .from(hubAssets)
      .where(where),
  ])
  return {
    items: rows.map((row) => publicAsset(row)),
    total: Number(counted[0]?.value ?? 0),
    page: input.page,
    pageSize: input.pageSize,
  }
}

/** 资产详情与版本历史；非公开资产仅作者或管理员可读。 */
export async function getHubAsset(
  assetId: string,
  viewer?: { kind: 'user' | 'manager'; id?: string },
) {
  const [row] = await db.select().from(hubAssets).where(eq(hubAssets.id, assetId)).limit(1)
  if (row === undefined) throw assetNotFound()
  const isAuthor = viewer?.kind === 'user' && viewer.id === row.authorId
  const isManager = viewer?.kind === 'manager'
  if (row.status !== 'published' && !isAuthor && !isManager) throw assetNotFound()
  const versions = await db
    .select()
    .from(hubAssetVersions)
    .where(eq(hubAssetVersions.assetId, assetId))
    .orderBy(desc(hubAssetVersions.createdAt))
  return publicAsset(row, versions)
}

/** 创建资产草稿与首个版本；manifest 与 sourceUrl 均需通过静态校验。 */
export async function createHubAsset(authorId: string, input: CreateInput, ip?: string | null) {
  if (!isValidAssetName(input.name)) {
    throw badRequest('Hub 资产名称格式不合法', 'HUB_ASSET_NAME_INVALID')
  }
  assertSafeHubUrl(input.sourceUrl)
  const checked = validateHubManifest(
    normalizeManifestForKind(input.kind, input.name, input.description, input.manifest),
  )
  const [existing] = await db
    .select({ id: hubAssets.id })
    .from(hubAssets)
    .where(and(eq(hubAssets.kind, input.kind), eq(hubAssets.name, input.name)))
    .limit(1)
  if (existing !== undefined) {
    throw conflict('同类型下已存在同名 Hub 资产', 'HUB_ASSET_NAME_TAKEN')
  }
  const id = randomUUID()
  await db.transaction(async (tx) => {
    await tx.insert(hubAssets).values({
      id,
      kind: input.kind,
      name: input.name,
      displayName: input.displayName,
      description: input.description,
      category: input.category,
      tags: input.tags,
      version: input.version,
      manifest: checked.manifest,
      sourceUrl: input.sourceUrl ?? null,
      checksum: checked.checksum,
      capabilities: checked.capabilities,
      surface: input.surface,
      status: 'draft',
      authorId,
    })
    await tx.insert(hubAssetVersions).values({
      id: randomUUID(),
      assetId: id,
      version: input.version,
      manifest: checked.manifest,
      checksum: checked.checksum,
      changelog: input.changelog ?? null,
    })
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: authorId,
    action: 'hub.asset.create',
    targetKind: 'hub_asset',
    targetId: id,
    metadata: { kind: input.kind, name: input.name, version: input.version },
    ip,
  })
  return getHubAsset(id, { kind: 'user', id: authorId })
}

/** 编辑自有草稿或被驳回资产；发布态资产必须通过新版本接口迭代。 */
export async function updateHubAsset(
  authorId: string,
  assetId: string,
  input: UpdateInput,
  ip?: string | null,
) {
  const existing = await ownedAsset(authorId, assetId)
  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw conflict('已发布资产请通过发布新版本更新', 'HUB_ASSET_IMMUTABLE_PUBLISHED')
  }
  const version = input.version ?? existing.version
  if (compareSemver(version, existing.version) < 0) {
    throw badRequest('新版本必须高于当前版本', 'HUB_VERSION_NOT_INCREASING')
  }
  const manifest = input.manifest ?? existing.manifest
  assertSafeHubUrl(input.sourceUrl === undefined ? existing.sourceUrl : input.sourceUrl)
  const checked = validateHubManifest(
    normalizeManifestForKind(
      existing.kind,
      existing.name,
      input.description ?? existing.description,
      manifest,
    ),
  )
  await db.transaction(async (tx) => {
    await tx
      .update(hubAssets)
      .set({
        displayName: input.displayName ?? existing.displayName,
        description: input.description ?? existing.description,
        category: input.category ?? existing.category,
        tags: input.tags ?? existing.tags,
        version,
        manifest: checked.manifest,
        sourceUrl: input.sourceUrl === undefined ? existing.sourceUrl : input.sourceUrl,
        checksum: checked.checksum,
        capabilities: checked.capabilities,
        surface: input.surface ?? existing.surface,
        status: 'draft',
        reviewNote: null,
      })
      .where(eq(hubAssets.id, assetId))
    const [versionRow] = await tx
      .select({ id: hubAssetVersions.id })
      .from(hubAssetVersions)
      .where(and(eq(hubAssetVersions.assetId, assetId), eq(hubAssetVersions.version, version)))
      .limit(1)
    if (versionRow === undefined) {
      await tx.insert(hubAssetVersions).values({
        id: randomUUID(),
        assetId,
        version,
        manifest: checked.manifest,
        checksum: checked.checksum,
        changelog: input.changelog ?? null,
      })
    } else {
      await tx
        .update(hubAssetVersions)
        .set({ manifest: checked.manifest, checksum: checked.checksum })
        .where(eq(hubAssetVersions.id, versionRow.id))
    }
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: authorId,
    action: 'hub.asset.update',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { version },
    ip,
  })
  return getHubAsset(assetId, { kind: 'user', id: authorId })
}

/** 提交审核：仅 draft / rejected 状态可进入 pending_review。 */
export async function submitHubAsset(authorId: string, assetId: string, ip?: string | null) {
  const existing = await ownedAsset(authorId, assetId)
  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw conflict('当前状态不可提交审核', 'HUB_STATUS_INVALID')
  }
  await db
    .update(hubAssets)
    .set({ status: 'pending_review', reviewNote: null })
    .where(eq(hubAssets.id, assetId))
  await writeHubAudit({
    actorKind: 'user',
    actorId: authorId,
    action: 'hub.asset.submit',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { version: existing.version },
    ip,
  })
  return getHubAsset(assetId, { kind: 'user', id: authorId })
}

/** 已发布资产发布新版本并重新进入审核队列。 */
export async function createHubAssetVersion(
  authorId: string,
  assetId: string,
  input: { version: string; manifest: Record<string, unknown>; changelog?: string | null },
  ip?: string | null,
) {
  const existing = await ownedAsset(authorId, assetId)
  if (existing.status !== 'published') {
    throw conflict('仅已发布资产可发布新版本', 'HUB_STATUS_INVALID')
  }
  if (compareSemver(input.version, existing.version) <= 0) {
    throw badRequest('新版本必须严格高于当前版本', 'HUB_VERSION_NOT_INCREASING')
  }
  const checked = validateHubManifest(
    normalizeManifestForKind(existing.kind, existing.name, existing.description, input.manifest),
  )
  await db.transaction(async (tx) => {
    await createVersion(
      assetId,
      input.version,
      checked.manifest,
      checked.checksum,
      input.changelog ?? null,
      null,
    )
    await tx
      .update(hubAssets)
      .set({
        version: input.version,
        manifest: checked.manifest,
        checksum: checked.checksum,
        capabilities: checked.capabilities,
        status: 'pending_review',
        reviewNote: null,
      })
      .where(eq(hubAssets.id, assetId))
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: authorId,
    action: 'hub.asset.version',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { from: existing.version, to: input.version },
    ip,
  })
  return getHubAsset(assetId, { kind: 'user', id: authorId })
}

/** 删除未发布资产；已发布资产只能走下架。 */
export async function deleteHubAsset(authorId: string, assetId: string, ip?: string | null) {
  const existing = await ownedAsset(authorId, assetId)
  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw conflict('已发布资产不可删除，请执行下架', 'HUB_ASSET_DELETE_FORBIDDEN')
  }
  await db.delete(hubAssets).where(eq(hubAssets.id, assetId))
  await writeHubAudit({
    actorKind: 'user',
    actorId: authorId,
    action: 'hub.asset.delete',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { kind: existing.kind, name: existing.name },
    ip,
  })
}

/** 管理员审核：通过置为 published，驳回必须填写意见。 */
export async function reviewHubAsset(
  reviewerId: string,
  assetId: string,
  input: ReviewInput,
  ip?: string | null,
) {
  const [asset] = await db.select().from(hubAssets).where(eq(hubAssets.id, assetId)).limit(1)
  if (asset === undefined) throw assetNotFound()
  if (asset.status !== 'pending_review') {
    throw conflict('仅待审核资产可执行审核', 'HUB_STATUS_INVALID')
  }
  if (input.decision === 'reject' && (input.comment ?? '').trim() === '') {
    throw badRequest('驳回必须填写审核意见', 'HUB_REVIEW_COMMENT_REQUIRED')
  }
  const [latestVersion] = await db
    .select()
    .from(hubAssetVersions)
    .where(and(eq(hubAssetVersions.assetId, assetId), eq(hubAssetVersions.version, asset.version)))
    .orderBy(desc(hubAssetVersions.createdAt))
    .limit(1)
  if (latestVersion === undefined) throw assetNotFound()
  const approved = input.decision === 'approve'
  await db.transaction(async (tx) => {
    await tx.insert(hubAssetReviews).values({
      id: randomUUID(),
      assetId,
      versionId: latestVersion.id,
      reviewerId,
      decision: input.decision,
      comment: input.comment ?? null,
    })
    await tx
      .update(hubAssets)
      .set({
        status: approved ? 'published' : 'rejected',
        reviewNote: input.comment ?? null,
        verificationLevel: approved
          ? (input.verificationLevel ?? 'verified')
          : asset.verificationLevel,
        publishedAt: approved ? new Date() : asset.publishedAt,
      })
      .where(eq(hubAssets.id, assetId))
    if (approved) {
      await tx
        .update(hubAssetVersions)
        .set({ publishedAt: new Date() })
        .where(eq(hubAssetVersions.id, latestVersion.id))
    }
  })
  await writeHubAudit({
    actorKind: 'manager',
    actorId: reviewerId,
    action: approved ? 'hub.asset.approve' : 'hub.asset.reject',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { version: asset.version, comment: input.comment ?? null },
    ip,
  })
  return getHubAsset(assetId, { kind: 'manager' })
}

/** 管理员审核列表：默认待审，可按状态筛选含历史。 */
export async function listHubReviews(
  status: 'pending_review' | 'published' | 'rejected' | 'deprecated' = 'pending_review',
) {
  const rows = await db
    .select()
    .from(hubAssets)
    .where(eq(hubAssets.status, status))
    .orderBy(desc(hubAssets.updatedAt))
    .limit(50)
  return rows.map((row) => publicAsset(row))
}

/** 管理员下架：已安装副本继续可用，但停止新安装与升级提示。 */
export async function deprecateHubAsset(
  reviewerId: string,
  assetId: string,
  reason: string,
  ip?: string | null,
) {
  const [asset] = await db.select().from(hubAssets).where(eq(hubAssets.id, assetId)).limit(1)
  if (asset === undefined) throw assetNotFound()
  if (asset.status !== 'published') throw conflict('仅已发布资产可下架', 'HUB_STATUS_INVALID')
  await db
    .update(hubAssets)
    .set({ status: 'deprecated', reviewNote: reason })
    .where(eq(hubAssets.id, assetId))
  await writeHubAudit({
    actorKind: 'manager',
    actorId: reviewerId,
    action: 'hub.asset.deprecate',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { reason, version: asset.version },
    ip,
  })
  return getHubAsset(assetId, { kind: 'manager' })
}

/** 管理员确认资产是否具备指定 surface，供安装服务复用。 */
export async function assertInstallableAsset(assetId: string, surface: 'cloud' | 'desktop') {
  const [asset] = await db.select().from(hubAssets).where(eq(hubAssets.id, assetId)).limit(1)
  if (asset === undefined || asset.status !== 'published') {
    throw notFound('Hub 资产不存在或已下架', 'HUB_ASSET_NOT_FOUND')
  }
  if (asset.surface !== 'both' && asset.surface !== surface) {
    throw forbidden('该资产不支持当前运行环境', 'HUB_INSTALL_UNSUPPORTED_SURFACE')
  }
  const [version] = await db
    .select()
    .from(hubAssetVersions)
    .where(and(eq(hubAssetVersions.assetId, assetId), eq(hubAssetVersions.version, asset.version)))
    .limit(1)
  return { asset, version }
}
