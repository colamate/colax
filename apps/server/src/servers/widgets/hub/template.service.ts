/**
 * @name template.service.ts
 * @description 四场景官方模版、个人模版管理与「一键起会话并装配资产」。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, eq } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { holaTemplates, hubAssets, hubInstallations } from '@common/database/schema.js'
import { badRequest, notFound } from '@common/libs/app-error.js'
import { writeHubAudit } from '@widget/hub/hub.audit.js'
import { installHubAsset } from '@widget/hub/hub.install.service.js'
import type {
  CreateHubTemplateSchema,
  HubTemplateQuerySchema,
  StartHubTemplateSchema,
  UpdateHubTemplateSchema,
} from '@widget/hub/hub.schemas.js'
import { createSession } from '@widget/session/session.service.js'
import { setSessionGoal } from '@widget/session/session.goal.js'

type CreateInput = z.infer<typeof CreateHubTemplateSchema>
type UpdateInput = z.infer<typeof UpdateHubTemplateSchema>
type StartInput = z.infer<typeof StartHubTemplateSchema>
type Scene = 'dev' | 'work' | 'study' | 'fun'

interface BuiltinTemplate {
  scene: Scene
  name: string
  description: string
  prompt: string
  variables: string[]
  permissionPreset: string
  goalText: string
  assetRefs: string[]
  manifest: Record<string, unknown>
}

const BUILTIN_TEMPLATES: readonly BuiltinTemplate[] = [
  {
    scene: 'dev',
    name: '开发排障',
    description: '定位报错、分析日志并给出可验证的修复补丁与测试步骤',
    prompt:
      '请针对 {{目标}} 排查问题：先复现与缩小范围，再定位根因，最后给出补丁与验证命令。仓库或日志线索：{{上下文}}',
    variables: ['目标', '上下文'],
    permissionPreset: 'workspace-write',
    goalText: '完成 {{目标}} 的定位与修复并给出验证结论',
    assetRefs: ['dev-diagnosis'],
    manifest: { scene: 'dev', category: 'development' },
  },
  {
    scene: 'dev',
    name: '例程自动化',
    description: '把重复的开发运维例程封装为可复用脚本与自动化任务',
    prompt: '请把 {{目标}} 固化为可重复执行的例程，要求幂等、可回滚，并附输入参数与执行说明。',
    variables: ['目标'],
    permissionPreset: 'workspace-write',
    goalText: '产出 {{目标}} 的自动化例程与验证结果',
    assetRefs: ['routine-automation'],
    manifest: { scene: 'dev', category: 'development' },
  },
  {
    scene: 'work',
    name: '资料研究',
    description: '围绕主题检索资料、交叉核对来源并输出结构化纪要',
    prompt:
      '请围绕 {{主题}} 做资料研究，列出关键结论、证据来源、分歧点与下一步行动，输出交付物格式：{{交付物}}',
    variables: ['主题', '交付物'],
    permissionPreset: 'read-only',
    goalText: '完成 {{主题}} 的结构化研究报告',
    assetRefs: ['research-brief'],
    manifest: { scene: 'work', category: 'office' },
  },
  {
    scene: 'study',
    name: '学习计划',
    description: '按目标与可用时间拆解学习路径、练习与复习节点',
    prompt: '请为 {{主题}} 制定 {{周期}} 的学习计划，包含每周目标、练习任务、检验方式与资料清单。',
    variables: ['主题', '周期'],
    permissionPreset: 'read-only',
    goalText: '制定并跟踪 {{主题}} 的学习计划',
    assetRefs: ['study-planner'],
    manifest: { scene: 'study', category: 'study' },
  },
  {
    scene: 'fun',
    name: '娱乐创作',
    description: '构思故事、角色、分镜或互动内容并保持风格一致',
    prompt: '请以 {{风格}} 创作 {{主题}}，给出设定、分镜与可继续扩展的下一步建议。',
    variables: ['主题', '风格'],
    permissionPreset: 'read-only',
    goalText: '完成 {{主题}} 的创意初稿',
    assetRefs: ['creative-story'],
    manifest: { scene: 'fun', category: 'entertainment' },
  },
]

function rowToTemplate(row: typeof holaTemplates.$inferSelect) {
  return {
    id: row.id,
    scene: row.scene,
    name: row.name,
    description: row.description,
    manifest: row.manifest,
    prompt: row.prompt,
    variables: row.variables,
    recommendedModel: row.recommendedModel,
    assetRefs: row.assetRefs,
    permissionPreset: row.permissionPreset,
    source: row.source,
    hubAssetId: row.hubAssetId,
    enabled: row.enabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** 首次访问时按用户幂等写入官方四场景模版。 */
export async function ensureBuiltinTemplates(ownerId: string): Promise<void> {
  const existing = await db
    .select({ id: holaTemplates.id })
    .from(holaTemplates)
    .where(eq(holaTemplates.ownerId, ownerId))
    .limit(1)
  if (existing.length > 0) return
  for (const item of BUILTIN_TEMPLATES) {
    await db
      .insert(holaTemplates)
      .values({
        id: randomUUID(),
        ownerId,
        scene: item.scene,
        name: item.name,
        description: item.description,
        manifest: item.manifest,
        prompt: item.prompt,
        variables: item.variables,
        permissionPreset: item.permissionPreset,
        assetRefs: item.assetRefs,
        source: 'builtin',
      })
      .onDuplicateKeyUpdate({ set: { description: item.description } })
  }
}

/** 用户模版列表，包含官方内置模版。 */
export async function listHubTemplates(
  ownerId: string,
  input: z.infer<typeof HubTemplateQuerySchema>,
) {
  await ensureBuiltinTemplates(ownerId)
  const rows = await db
    .select()
    .from(holaTemplates)
    .where(
      input.scene === undefined
        ? eq(holaTemplates.ownerId, ownerId)
        : and(eq(holaTemplates.ownerId, ownerId), eq(holaTemplates.scene, input.scene)),
    )
    .orderBy(asc(holaTemplates.scene), asc(holaTemplates.name))
  return rows.map(rowToTemplate)
}

async function ownedTemplate(ownerId: string, templateId: string) {
  const [row] = await db
    .select()
    .from(holaTemplates)
    .where(and(eq(holaTemplates.id, templateId), eq(holaTemplates.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('场景模版不存在', 'HUB_TEMPLATE_NOT_FOUND')
  }
  return row
}

/** 创建用户自定义场景模版。 */
export async function createHubTemplate(ownerId: string, input: CreateInput) {
  await ensureBuiltinTemplates(ownerId)
  const id = randomUUID()
  await db.insert(holaTemplates).values({
    id,
    ownerId,
    scene: input.scene,
    name: input.name,
    description: input.description,
    manifest: input.manifest,
    prompt: input.prompt,
    variables: input.variables,
    recommendedModel: input.recommendedModel ?? null,
    assetRefs: input.assetRefs,
    permissionPreset: input.permissionPreset ?? null,
    source: 'user',
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: ownerId,
    action: 'hub.template.create',
    targetKind: 'hola_template',
    targetId: id,
    metadata: { scene: input.scene, name: input.name },
  })
  return rowToTemplate(await ownedTemplate(ownerId, id))
}

/** 更新用户自定义模版；内置官方模版不可修改。 */
export async function updateHubTemplate(ownerId: string, templateId: string, input: UpdateInput) {
  const existing = await ownedTemplate(ownerId, templateId)
  if (existing.source !== 'user') {
    throw badRequest('官方内置模版不可修改，可复制后自定义', 'HUB_TEMPLATE_IMMUTABLE')
  }
  await db
    .update(holaTemplates)
    .set({
      scene: input.scene ?? existing.scene,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      manifest: input.manifest ?? existing.manifest,
      prompt: input.prompt ?? existing.prompt,
      variables: input.variables ?? existing.variables,
      recommendedModel:
        input.recommendedModel === undefined ? existing.recommendedModel : input.recommendedModel,
      assetRefs: input.assetRefs ?? existing.assetRefs,
      permissionPreset:
        input.permissionPreset === undefined ? existing.permissionPreset : input.permissionPreset,
    })
    .where(eq(holaTemplates.id, templateId))
  return rowToTemplate(await ownedTemplate(ownerId, templateId))
}

/** 删除用户自定义模版；内置官方模版不可删除。 */
export async function deleteHubTemplate(ownerId: string, templateId: string) {
  const existing = await ownedTemplate(ownerId, templateId)
  if (existing.source !== 'user') {
    throw badRequest('官方内置模版不可删除', 'HUB_TEMPLATE_IMMUTABLE')
  }
  await db.delete(holaTemplates).where(eq(holaTemplates.id, templateId))
  await writeHubAudit({
    actorKind: 'user',
    actorId: ownerId,
    action: 'hub.template.delete',
    targetKind: 'hola_template',
    targetId: templateId,
    metadata: { name: existing.name },
  })
}

function substituteVariables(prompt: string, variables: Record<string, string>): string {
  return prompt.replace(/\{\{([^}]+)\}\}/g, (match, rawKey: string) => {
    const key = rawKey.trim()
    return variables[key] ?? match
  })
}

/**
 * 从模版一键创建会话：按 `assetRefs` 装配已发布 Hub 资产、注入目标与渲染后的初始提示词。
 *
 * @returns 新建会话、待发送的初始提示词与装配结果
 */
export async function startHubTemplate(
  ownerId: string,
  templateId: string,
  input: StartInput,
  ip?: string | null,
) {
  const template = await ownedTemplate(ownerId, templateId)
  const manifest = template.manifest as Record<string, unknown>
  const installed: string[] = []
  const agentIds: string[] = []
  for (const ref of template.assetRefs) {
    const [asset] = await db
      .select()
      .from(hubAssets)
      .where(and(eq(hubAssets.status, 'published'), eq(hubAssets.name, ref)))
      .limit(1)
    if (asset === undefined) continue
    const [existing] = await db
      .select()
      .from(hubInstallations)
      .where(and(eq(hubInstallations.ownerId, ownerId), eq(hubInstallations.assetId, asset.id)))
      .limit(1)
    const result =
      existing ??
      (await installHubAsset(ownerId, asset.id, { strategy: 'keep_local' }, ip)).installation
    installed.push(asset.name)
    if (result.targetKind === 'agent') agentIds.push(result.targetId)
  }
  const prompt = substituteVariables(template.prompt, input.variables)
  const goalText =
    typeof manifest.goalText === 'string'
      ? substituteVariables(manifest.goalText, input.variables)
      : undefined
  const session = await createSession(ownerId, {
    title: input.title ?? template.name,
    permissionPreset: (template.permissionPreset ?? undefined) as
      'read-only' | 'workspace-write' | 'full-access' | undefined,
    ...(agentIds.length > 0 ? { agentIds } : {}),
    ...(template.recommendedModel === null ? {} : { model: template.recommendedModel }),
  })
  if (goalText !== undefined && goalText.trim() !== '') {
    await setSessionGoal(ownerId, session.id, goalText)
  }
  await writeHubAudit({
    actorKind: 'user',
    actorId: ownerId,
    action: 'hub.template.start',
    targetKind: 'hola_template',
    targetId: templateId,
    metadata: { sessionId: session.id, installed },
    ip,
  })
  return { session, prompt, installed }
}
