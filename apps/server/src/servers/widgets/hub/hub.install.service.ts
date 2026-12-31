/**
 * @name hub.install.service.ts
 * @description Hub 资产一键安装、版本升级与卸载，复用个人 hola_* 资产的既有管线。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, eq, sql } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import {
  agents,
  holaTemplates,
  hubAssets,
  hubInstallations,
  mcpServers,
  skills,
} from '@common/database/schema.js'
import { badRequest, forbidden, notFound } from '@common/libs/app-error.js'
import { writeHubAudit } from '@widget/hub/hub.audit.js'
import { assertInstallableAsset } from '@widget/hub/hub.service.js'
import { compareSemver } from '@widget/hub/hub.validation.js'
import { createAgent } from '@widget/openbot/assets/agent.service.js'
import { assetRuntimeSurface } from '@widget/openbot/assets/asset.runtime.js'
import {
  importMcpServer,
  syncMcpServer,
  updateMcpServer,
} from '@widget/openbot/assets/mcp.service.js'
import { importSkill, syncSkill } from '@widget/openbot/assets/skill.service.js'

type InstallInput = {
  secrets?: { env?: Record<string, string>; headers?: Record<string, string> }
  strategy: 'keep_local' | 'overwrite'
}

type ResolvedVersion = NonNullable<Awaited<ReturnType<typeof assertInstallableAsset>>['version']>

function runtimeSurface(): 'cloud' | 'desktop' {
  return assetRuntimeSurface() === 'cloud' ? 'cloud' : 'desktop'
}

async function materialize(
  ownerId: string,
  kind: string,
  name: string,
  description: string,
  version: ResolvedVersion,
  assetId: string,
  input: InstallInput,
): Promise<string> {
  const manifest = (version.manifest ?? {}) as Record<string, unknown>
  if (kind === 'agent') {
    const agent = await createAgent(ownerId, {
      name,
      description: description.slice(0, 255),
      config: { ...manifest, hubAssetId: assetId, hubVersion: version.version },
    })
    return agent.id
  }
  if (kind === 'skill') {
    const skill = await importSkill(
      ownerId,
      {
        source: {
          kind: 'inline',
          manifest: {
            ...manifest,
            market: 'hub',
            hubAssetId: assetId,
            version: version.version,
          },
        },
      },
      { source: 'local' },
    )
    try {
      await syncSkill(ownerId, skill.id)
    } catch {
      // 探测状态由 hola_skills.status 表达，不阻断安装落库。
    }
    return skill.id
  }
  if (kind === 'mcp') {
    const transport = manifest.transport
    if (runtimeSurface() === 'cloud' && transport === 'stdio') {
      throw forbidden('云端不支持 stdio 类型 MCP 资产', 'HUB_INSTALL_UNSUPPORTED_SURFACE')
    }
    const server = await importMcpServer(ownerId, {
      source: { kind: 'inline', manifest },
    })
    if (input.secrets !== undefined) {
      await updateMcpServer(ownerId, server.id, { secrets: input.secrets })
    }
    try {
      await syncMcpServer(ownerId, server.id)
    } catch {
      // 探测与 needs_auth 由 hola_mcp_servers.status 表达，不阻断安装落库。
    }
    return server.id
  }
  if (kind === 'template') {
    const id = randomUUID()
    await db.insert(holaTemplates).values({
      id,
      ownerId,
      scene: (typeof manifest.scene === 'string' ? manifest.scene : 'dev') as
        'dev' | 'work' | 'study' | 'fun',
      name,
      description,
      manifest,
      prompt: typeof manifest.prompt === 'string' ? manifest.prompt : '',
      variables: Array.isArray(manifest.variables)
        ? manifest.variables.filter((item): item is string => typeof item === 'string')
        : [],
      recommendedModel:
        typeof manifest.recommendedModel === 'string' ? manifest.recommendedModel : null,
      assetRefs: Array.isArray(manifest.assetRefs)
        ? manifest.assetRefs.filter((item): item is string => typeof item === 'string')
        : [],
      permissionPreset:
        typeof manifest.permissionPreset === 'string' ? manifest.permissionPreset : null,
      source: 'hub',
      hubAssetId: assetId,
    })
    return id
  }
  throw badRequest('不支持的 Hub 资产类型', 'HUB_ASSET_KIND_INVALID')
}

async function removePersonalTarget(ownerId: string, targetKind: string, targetId: string) {
  if (targetKind === 'agent') {
    await db.delete(agents).where(and(eq(agents.id, targetId), eq(agents.ownerId, ownerId)))
  } else if (targetKind === 'skill') {
    await db.delete(skills).where(and(eq(skills.id, targetId), eq(skills.ownerId, ownerId)))
  } else if (targetKind === 'mcp') {
    await db
      .delete(mcpServers)
      .where(and(eq(mcpServers.id, targetId), eq(mcpServers.ownerId, ownerId)))
  } else if (targetKind === 'template') {
    await db
      .delete(holaTemplates)
      .where(and(eq(holaTemplates.id, targetId), eq(holaTemplates.ownerId, ownerId)))
  }
}

function formatInstallation(
  row: typeof hubInstallations.$inferSelect,
  asset?: typeof hubAssets.$inferSelect,
) {
  return {
    id: row.id,
    assetId: row.assetId,
    assetName: asset?.name ?? null,
    displayName: asset?.displayName ?? null,
    kind: asset?.kind ?? row.targetKind,
    targetKind: row.targetKind,
    targetId: row.targetId,
    installedVersion: row.installedVersion,
    latestVersion: asset?.version ?? null,
    updateAvailable:
      asset !== undefined &&
      asset.status === 'published' &&
      compareSemver(asset.version, row.installedVersion) > 0,
    syncedAt: row.syncedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** 安装已发布资产到个人 hola_* 表；同一用户重复安装幂等返回既有记录。 */
export async function installHubAsset(
  ownerId: string,
  assetId: string,
  input: InstallInput,
  ip?: string | null,
) {
  const { asset, version } = await assertInstallableAsset(assetId, runtimeSurface())
  if (version === undefined) throw notFound('Hub 资产版本不存在', 'HUB_VERSION_NOT_FOUND')
  const [existing] = await db
    .select()
    .from(hubInstallations)
    .where(and(eq(hubInstallations.ownerId, ownerId), eq(hubInstallations.assetId, assetId)))
    .limit(1)
  if (existing !== undefined) {
    return { installation: formatInstallation(existing, asset), created: false }
  }
  const targetId = await materialize(
    ownerId,
    asset.kind,
    asset.name,
    asset.description,
    version,
    assetId,
    input,
  )
  const id = randomUUID()
  await db.transaction(async (tx) => {
    await tx.insert(hubInstallations).values({
      id,
      assetId,
      versionId: version.id,
      ownerId,
      targetKind: asset.kind,
      targetId,
      installedVersion: asset.version,
      syncedAt: new Date(),
    })
    // 卸载不自减，installCount 表示累计安装量。
    await tx
      .update(hubAssets)
      .set({ installCount: sql`${hubAssets.installCount} + 1` })
      .where(eq(hubAssets.id, assetId))
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: ownerId,
    action: 'hub.asset.install',
    targetKind: 'hub_asset',
    targetId: assetId,
    metadata: { version: asset.version, targetId },
    ip,
  })
  const [row] = await db.select().from(hubInstallations).where(eq(hubInstallations.id, id)).limit(1)
  if (row === undefined) throw notFound('安装记录不存在', 'HUB_INSTALLATION_NOT_FOUND')
  return { installation: formatInstallation(row, asset), created: true }
}

/** 当前用户的安装列表与可更新版本提示。 */
export async function listHubInstallations(ownerId: string) {
  const rows = await db
    .select()
    .from(hubInstallations)
    .where(eq(hubInstallations.ownerId, ownerId))
    .orderBy(sql`${hubInstallations.updatedAt} DESC`)
  const assets = await db.select().from(hubAssets)
  const byId = new Map(assets.map((item) => [item.id, item]))
  return rows.map((row) => formatInstallation(row, byId.get(row.assetId)))
}

async function ownedInstallation(ownerId: string, installationId: string) {
  const [row] = await db
    .select()
    .from(hubInstallations)
    .where(and(eq(hubInstallations.id, installationId), eq(hubInstallations.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('安装记录不存在', 'HUB_INSTALLATION_NOT_FOUND')
  }
  return row
}

/** 升级已安装资产；默认保留本地配置，仅显式 overwrite 覆盖个人资产 manifest。 */
export async function updateHubInstallation(
  ownerId: string,
  installationId: string,
  input: InstallInput,
  ip?: string | null,
) {
  const existing = await ownedInstallation(ownerId, installationId)
  const { asset, version } = await assertInstallableAsset(existing.assetId, runtimeSurface())
  if (version === undefined) throw notFound('Hub 资产版本不存在', 'HUB_VERSION_NOT_FOUND')
  if (compareSemver(asset.version, existing.installedVersion) <= 0) {
    return { installation: formatInstallation(existing, asset), updated: false }
  }
  let targetId = existing.targetId
  if (input.strategy === 'overwrite') {
    await removePersonalTarget(ownerId, existing.targetKind, existing.targetId)
    targetId = await materialize(
      ownerId,
      asset.kind,
      asset.name,
      asset.description,
      version,
      asset.id,
      input,
    )
  }
  await db
    .update(hubInstallations)
    .set({
      versionId: version.id,
      targetId,
      installedVersion: asset.version,
      syncedAt: new Date(),
    })
    .where(eq(hubInstallations.id, installationId))
  await writeHubAudit({
    actorKind: 'user',
    actorId: ownerId,
    action: 'hub.installation.update',
    targetKind: 'hub_asset',
    targetId: asset.id,
    metadata: { from: existing.installedVersion, to: asset.version, strategy: input.strategy },
    ip,
  })
  const [row] = await db
    .select()
    .from(hubInstallations)
    .where(eq(hubInstallations.id, installationId))
    .limit(1)
  if (row === undefined) throw notFound('安装记录不存在', 'HUB_INSTALLATION_NOT_FOUND')
  return { installation: formatInstallation(row, asset), updated: true }
}

/** 卸载个人安装：只移除个人资产与关联记录，不回退累计安装量。 */
export async function uninstallHubInstallation(
  ownerId: string,
  installationId: string,
  ip?: string | null,
) {
  const existing = await ownedInstallation(ownerId, installationId)
  await removePersonalTarget(ownerId, existing.targetKind, existing.targetId)
  await db.delete(hubInstallations).where(eq(hubInstallations.id, installationId))
  await writeHubAudit({
    actorKind: 'user',
    actorId: ownerId,
    action: 'hub.installation.uninstall',
    targetKind: 'hub_asset',
    targetId: existing.assetId,
    metadata: { version: existing.installedVersion },
    ip,
  })
}
