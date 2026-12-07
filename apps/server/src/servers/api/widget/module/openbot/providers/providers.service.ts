/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '../../../../../common/database/client.js'
import { aiProviders } from '../../../../../common/database/schema.js'
import { notFound } from '../../../../../common/libs/app-error.js'
import { decryptSecret, encryptSecret } from '../../../../../common/libs/provider-cipher.js'
import type { CreateProviderSchema, UpdateProviderSchema } from './providers.schemas.js'

type CreateInput = z.infer<typeof CreateProviderSchema>
type UpdateInput = z.infer<typeof UpdateProviderSchema>
type ProviderRow = typeof aiProviders.$inferSelect

/** 可安全返回给浏览器的供应商投影，不包含任何密文。 */
export interface PublicProvider {
  id: string
  kind: ProviderRow['kind']
  label: string
  baseUrl: string | null
  model: string | null
  contextWindow: number | null
  maxOutput: number | null
  reasoning: boolean
  priority: number
  isDefault: boolean
  enabled: boolean
  hasApiKey: boolean
  createdAt: Date
  updatedAt: Date
}

/** 聊天运行时解析出的供应商及其明文密钥。 */
export interface ResolvedProvider {
  provider: PublicProvider
  apiKey: string | undefined
}

/** 供应商类型对应的 OpenAI 兼容默认端点与模型；`custom` 留给用户自行填写。 */
const PROVIDER_DEFAULTS: Record<
  ProviderRow['kind'],
  { baseUrl: string | null; model: string | null }
> = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-3-5-sonnet-20241022' },
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  custom: { baseUrl: null, model: null },
}

/**
 * 返回供应商类型的默认路由。
 * 用户只填了名称/密钥时，按类型补齐端点与模型，避免把 DeepSeek 密钥发到本地 mock 端点。
 */
export function providerDefaults(kind: ProviderRow['kind']): {
  baseUrl: string | null
  model: string | null
} {
  return PROVIDER_DEFAULTS[kind]
}

/** API 返回前剥离密文，只暴露 `hasApiKey`；空字段按类型补默认值。 */
function toPublic(row: ProviderRow): PublicProvider {
  const defaults = providerDefaults(row.kind)
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    baseUrl: row.baseUrl ?? defaults.baseUrl,
    model: row.model ?? defaults.model,
    contextWindow: row.contextWindow,
    maxOutput: row.maxOutput,
    reasoning: row.reasoning,
    priority: row.priority,
    isDefault: row.isDefault,
    enabled: row.enabled,
    hasApiKey: row.apiKeyCipher !== null && row.apiKeyCipher !== '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

async function ownedProvider(ownerId: string, id: string): Promise<ProviderRow> {
  const [row] = await db
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.id, id), eq(aiProviders.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) {
    throw notFound('Provider not found', 'PROVIDER_NOT_FOUND')
  }
  return row
}

/**
 * 列出当前用户的供应商，默认项、优先级和更新时间依次决定顺序。
 *
 * @param ownerId 当前用户 ID，来自 JWT `sub`
 */
export async function listProviders(ownerId: string): Promise<PublicProvider[]> {
  const rows = await db
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.ownerId, ownerId))
    .orderBy(desc(aiProviders.isDefault), desc(aiProviders.priority), desc(aiProviders.updatedAt))
  return rows.map(toPublic)
}

function cipherInput(apiKey: string | null | undefined): string | null | undefined {
  if (apiKey === undefined) {
    return undefined
  }
  if (apiKey === null || apiKey === '') {
    return null
  }
  return encryptSecret(apiKey)
}

/**
 * 新建供应商；`isDefault` 为真时先清除该用户其他默认项。
 *
 * @param input `apiKey` 只写，写入前会加密
 * @returns 不含密钥明文的供应商
 */
export async function createProvider(ownerId: string, input: CreateInput): Promise<PublicProvider> {
  const id = randomUUID()
  await db.transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx
        .update(aiProviders)
        .set({ isDefault: false })
        .where(and(eq(aiProviders.ownerId, ownerId), eq(aiProviders.isDefault, true)))
    }
    const defaults = providerDefaults(input.kind)
    await tx.insert(aiProviders).values({
      id,
      ownerId,
      kind: input.kind,
      label: input.label,
      baseUrl: input.baseUrl ?? defaults.baseUrl,
      apiKeyCipher: cipherInput(input.apiKey) ?? null,
      model: input.model ?? defaults.model,
      contextWindow: input.contextWindow ?? null,
      maxOutput: input.maxOutput ?? null,
      reasoning: input.reasoning ?? false,
      priority: input.priority ?? 0,
      isDefault: input.isDefault ?? false,
      enabled: input.enabled ?? true,
    })
  })
  return toPublic(await ownedProvider(ownerId, id))
}

/**
 * 局部更新供应商；未提供 `apiKey` 时保留原密钥。
 *
 * @throws 供应商不存在或不属于当前用户时抛出 404 错误
 */
export async function updateProvider(
  ownerId: string,
  id: string,
  input: UpdateInput,
): Promise<PublicProvider> {
  await ownedProvider(ownerId, id)
  const defaults = providerDefaults(input.kind ?? 'custom')
  const baseUrl =
    input.baseUrl === undefined
      ? undefined
      : input.baseUrl === null || input.baseUrl === ''
        ? defaults.baseUrl
        : input.baseUrl
  const model =
    input.model === undefined
      ? undefined
      : input.model === null || input.model === ''
        ? defaults.model
        : input.model
  const apiKeyCipher = cipherInput(input.apiKey)
  await db.transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx
        .update(aiProviders)
        .set({ isDefault: false })
        .where(and(eq(aiProviders.ownerId, ownerId), eq(aiProviders.isDefault, true)))
    }
    await tx
      .update(aiProviders)
      .set({
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(baseUrl !== undefined ? { baseUrl } : {}),
        ...(apiKeyCipher !== undefined ? { apiKeyCipher } : {}),
        ...(model !== undefined ? { model } : {}),
        ...(input.contextWindow !== undefined ? { contextWindow: input.contextWindow } : {}),
        ...(input.maxOutput !== undefined ? { maxOutput: input.maxOutput } : {}),
        ...(input.reasoning !== undefined ? { reasoning: input.reasoning } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      })
      .where(and(eq(aiProviders.id, id), eq(aiProviders.ownerId, ownerId)))
  })
  return toPublic(await ownedProvider(ownerId, id))
}

/**
 * 删除供应商；记录不存在时同样返回 404，避免泄露他人资源是否存在。
 */
export async function deleteProvider(ownerId: string, id: string): Promise<void> {
  const removed = await db
    .delete(aiProviders)
    .where(and(eq(aiProviders.id, id), eq(aiProviders.ownerId, ownerId)))
  if (removed[0].affectedRows === 0) {
    throw notFound('Provider not found', 'PROVIDER_NOT_FOUND')
  }
}

/**
 * 选择新对话运行时使用的供应商：显式默认项优先，其次是优先级最高的启用项。
 * 没有任何可用记录时返回 `undefined`，由部署环境变量 `OPENBOT_CHAT_*` 兜底。
 *
 * @param ownerId 当前用户 ID，来自 JWT `sub`
 * @returns 供应商公开信息与已解密密钥；未配置时为 `undefined`
 */
export async function resolveChatProvider(
  ownerId: string,
  kind?: ProviderRow['kind'],
): Promise<ResolvedProvider | undefined> {
  const load = async (filterKind?: ProviderRow['kind']): Promise<ProviderRow | undefined> => {
    const rows = await db
      .select()
      .from(aiProviders)
      .where(
        and(
          eq(aiProviders.ownerId, ownerId),
          eq(aiProviders.enabled, true),
          ...(filterKind === undefined ? [] : [eq(aiProviders.kind, filterKind)]),
        ),
      )
      .orderBy(desc(aiProviders.isDefault), desc(aiProviders.priority), desc(aiProviders.updatedAt))
      .limit(1)
    return rows[0]
  }
  const row = (await load(kind)) ?? (kind === undefined ? undefined : await load())
  if (row === undefined) {
    return undefined
  }
  return { provider: toPublic(row), apiKey: decryptSecret(row.apiKeyCipher) }
}
