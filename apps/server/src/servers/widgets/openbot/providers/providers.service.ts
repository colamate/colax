/**
 * @name providers.service.ts
 * @description 供应商目录中的一个模型条目：请求 id、选择器顺序与单模型容量覆盖。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { aiProviders, providerModels } from '@common/database/schema.js'
import { badRequest, notFound } from '@common/libs/app-error.js'
import { decryptSecret, encryptSecret } from '@common/libs/provider-cipher.js'
import { getVendor } from '@widget/openbot/providers/vendors.catalog.js'
import {
  probeEndpoint,
  wireForKind,
  type ProviderKind,
} from '@widget/openbot/providers/probe.service.js'
import type {
  CreateProviderSchema,
  UpdateProviderSchema,
} from '@widget/openbot/providers/providers.schemas.js'

type CreateInput = z.infer<typeof CreateProviderSchema>
type UpdateInput = z.infer<typeof UpdateProviderSchema>
type ProviderRow = typeof aiProviders.$inferSelect

/** 供应商目录中的一个模型条目：请求 id、选择器顺序与单模型容量覆盖。 */
export interface ProviderModelItem {
  id: string
  model: string
  position: number
  contextWindow: number | null
  maxOutput: number | null
  /** 输入价格（USD / 百万 tokens）；null 表示未设置。 */
  inputPrice: number | null
  /** 输出价格（USD / 百万 tokens）；null 表示未设置。 */
  outputPrice: number | null
  /** 是否允许会话选择该模型。 */
  enabled: boolean
  /** 支持的输入类型；服务端把 null 归一化为仅文本。 */
  modalities: readonly string[]
  /** 厂商目录回填的推理档位；未知时为 null，仅用于展示。 */
  reasoningEfforts: readonly string[] | null
}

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
  apiKeyEnv: string | null
  /** 建档来源的厂商目录 id；手动填写为 null，只用于展示回填。 */
  vendorId: string | null
  compat: Record<string, unknown> | null
  models: ProviderModelItem[]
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

/** 前端供应商类型元数据：展示名、接线协议、默认值与新手提示。 */
export interface ProviderKindMeta {
  kind: ProviderRow['kind']
  label: string
  wire: string
  defaultBaseUrl: string | null
  defaultModel: string | null
  hint: string
}

const PROVIDER_KIND_HINTS: Record<ProviderRow['kind'], { label: string; hint: string }> = {
  openai: { label: 'OpenAI', hint: '官方或 OpenAI 兼容中转，密钥以 sk- 开头' },
  anthropic: {
    label: 'Anthropic',
    hint: '走原生 Messages 协议直连 api.anthropic.com，中转站请用“OpenAI 兼容”类型',
  },
  deepseek: { label: 'DeepSeek', hint: '官方 api.deepseek.com，模型如 deepseek-chat' },
  custom: {
    label: 'OpenAI 兼容',
    hint: '第三方网关：OpenRouter、硅基流动、月之暗面、Ollama、vLLM 等，填其 /v1 地址',
  },
}

/**
 * 列出四种供应商类型的元数据，供前端表单与默认填充使用。
 * 与 `PROVIDER_DEFAULTS` 同源，避免两端各写一套默认值。
 *
 * @returns 按 openai/anthropic/deepseek/custom 顺序的元数据
 */
export function listProviderKinds(): ProviderKindMeta[] {
  return (Object.keys(PROVIDER_KIND_HINTS) as Array<ProviderRow['kind']>).map((kind) => ({
    kind,
    label: PROVIDER_KIND_HINTS[kind].label,
    wire: wireForKind(kind as ProviderKind),
    defaultBaseUrl: PROVIDER_DEFAULTS[kind].baseUrl,
    defaultModel: PROVIDER_DEFAULTS[kind].model,
    hint: PROVIDER_KIND_HINTS[kind].hint,
  }))
}

export interface ProviderTestInput {
  kind?: ProviderRow['kind'] | undefined
  baseUrl?: string | null | undefined
  apiKey?: string | null | undefined
  providerId?: string | null | undefined
}

export interface ProviderTestResult {
  reachable: boolean
  models: string[]
  error?: string
}

/**
 * 测试第三方网关连通性并拉取其模型列表。
 *
 * 显式 `baseUrl/apiKey` 优先；缺省时用 `providerId` 指向的已存供应商
 *（密钥在服务端解密，绝不回传）。只读探针，不落库、不消费 token。
 *
 * @param ownerId 当前用户 ID，来自 JWT `sub`
 * @param input 显式连接参数或已存供应商 id
 * @returns 可达性、模型 id 列表与失败原因
 * @throws 既无显式地址又无有效 `providerId` 时抛出 400
 */
export async function testProviderConnection(
  ownerId: string,
  input: ProviderTestInput,
): Promise<ProviderTestResult> {
  let kind: ProviderRow['kind'] = input.kind ?? 'custom'
  let baseUrl = input.baseUrl ?? null
  let apiKey = input.apiKey ?? null
  const providerId = input.providerId ?? undefined
  if ((baseUrl === null || apiKey === null) && providerId !== undefined && providerId !== '') {
    const row = await ownedProvider(ownerId, providerId)
    kind = baseUrl === null && input.kind === undefined ? row.kind : kind
    if (baseUrl === null) {
      baseUrl = row.baseUrl ?? providerDefaults(row.kind).baseUrl
    }
    if (apiKey === null) {
      apiKey = resolveApiKey(row) ?? null
    }
  }
  if (baseUrl === null || baseUrl.trim() === '') {
    throw badRequest('请填写网关地址，或选择一个已保存的供应商', 'PROVIDER_TEST_NO_BASE_URL')
  }
  return probeEndpoint({
    baseUrl: baseUrl.trim(),
    apiKey: apiKey ?? '',
    wire: wireForKind(kind),
  })
}

/** API 返回前剥离密文，只暴露 `hasApiKey`；空字段按类型补默认值。 */
function toPublic(row: ProviderRow, models: ProviderModelItem[]): PublicProvider {
  const defaults = providerDefaults(row.kind)
  const vendor = row.vendorId === null ? undefined : getVendor(row.vendorId)
  const withEfforts = models.map((item) => {
    const catalog = vendor?.models.find((entry) => entry.id === item.model)
    return {
      ...item,
      // 已存价格优先，其次回填厂商目录（不落库），用户编辑后覆盖目录值。
      inputPrice: item.inputPrice ?? catalog?.inputPrice ?? null,
      outputPrice: item.outputPrice ?? catalog?.outputPrice ?? null,
      reasoningEfforts: catalog?.reasoningEfforts ?? null,
    }
  })
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    baseUrl: row.baseUrl ?? defaults.baseUrl,
    model: row.model ?? defaults.model,
    contextWindow: row.contextWindow,
    maxOutput: row.maxOutput,
    reasoning: row.reasoning,
    apiKeyEnv: row.apiKeyEnv,
    vendorId: row.vendorId,
    compat: row.compat,
    models: withEfforts,
    priority: row.priority,
    isDefault: row.isDefault,
    enabled: row.enabled,
    hasApiKey: row.apiKeyCipher !== null && row.apiKeyCipher !== '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

/** 按 `(providerId, position)` 排序读出目录，供列表与运行时共用。 */
async function loadModels(providerId: string): Promise<ProviderModelItem[]> {
  const rows = await db
    .select({
      id: providerModels.id,
      model: providerModels.model,
      position: providerModels.position,
      contextWindow: providerModels.contextWindow,
      maxOutput: providerModels.maxOutput,
      inputPrice: providerModels.inputPrice,
      outputPrice: providerModels.outputPrice,
      enabled: providerModels.enabled,
      modalities: providerModels.modalities,
    })
    .from(providerModels)
    .where(eq(providerModels.providerId, providerId))
    .orderBy(asc(providerModels.position), asc(providerModels.model))
  return rows.map((row) => ({
    id: row.id,
    model: row.model,
    position: row.position,
    contextWindow: row.contextWindow,
    maxOutput: row.maxOutput,
    inputPrice: row.inputPrice,
    outputPrice: row.outputPrice,
    enabled: row.enabled,
    modalities: row.modalities ?? ['text'],
    // 推理档位由 toPublic 按 vendorId 回填，这里先占位。
    reasoningEfforts: null,
  }))
}

/** 目录条目的归一化形态：字符串只带 id，对象可带单模型容量与价格覆盖。 */
export interface NormalizedModelEntry {
  model: string
  contextWindow: number | null
  maxOutput: number | null
  inputPrice: number | null
  outputPrice: number | null
  enabled: boolean
  modalities: string[]
}

/**
 * 整单替换一个供应商的模型目录（“更新列表”语义）。
 * 空数组表示清空目录；调用方负责保证默认模型仍在其中。
 */
async function saveModels(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  providerId: string,
  models: readonly NormalizedModelEntry[],
): Promise<void> {
  await tx.delete(providerModels).where(eq(providerModels.providerId, providerId))
  if (models.length === 0) {
    return
  }
  await tx.insert(providerModels).values(
    models.map((item, index) => ({
      id: randomUUID(),
      providerId,
      model: item.model,
      position: index,
      contextWindow: item.contextWindow,
      maxOutput: item.maxOutput,
      inputPrice: item.inputPrice,
      outputPrice: item.outputPrice,
      enabled: item.enabled,
      modalities: [...item.modalities],
    })),
  )
}

/**
 * 去重并保序，供创建/更新入口共用；同名条目以后出现的补齐缺失容量与价格。
 *
 * @param models 字符串或带容量/价格的对象数组
 * @returns 去重后的条目，顺序即首次出现顺序
 */
function normalizeModelEntries(
  models: readonly (
    | string
    | {
        model: string
        contextWindow?: number | null
        maxOutput?: number | null
        inputPrice?: number | null
        outputPrice?: number | null
        enabled?: boolean
        modalities?: readonly string[]
      }
  )[],
): NormalizedModelEntry[] {
  const merged = new Map<string, NormalizedModelEntry>()
  for (const entry of models) {
    const name = (typeof entry === 'string' ? entry : entry.model).trim()
    if (name === '') {
      continue
    }
    const existing = merged.get(name)
    if (existing !== undefined) {
      if (typeof entry !== 'string') {
        if (existing.contextWindow === null && entry.contextWindow != null) {
          existing.contextWindow = entry.contextWindow
        }
        if (existing.maxOutput === null && entry.maxOutput != null) {
          existing.maxOutput = entry.maxOutput
        }
        if (existing.inputPrice === null && entry.inputPrice != null) {
          existing.inputPrice = entry.inputPrice
        }
        if (existing.outputPrice === null && entry.outputPrice != null) {
          existing.outputPrice = entry.outputPrice
        }
        if (entry.enabled === true) {
          existing.enabled = true
        }
        if (entry.modalities !== undefined && entry.modalities.length > 0) {
          existing.modalities = [...new Set([...existing.modalities, ...entry.modalities])]
        }
      }
      continue
    }
    merged.set(name, {
      model: name,
      contextWindow: typeof entry === 'string' ? null : (entry.contextWindow ?? null),
      maxOutput: typeof entry === 'string' ? null : (entry.maxOutput ?? null),
      inputPrice: typeof entry === 'string' ? null : (entry.inputPrice ?? null),
      outputPrice: typeof entry === 'string' ? null : (entry.outputPrice ?? null),
      enabled: typeof entry === 'string' ? true : (entry.enabled ?? true),
      modalities: typeof entry === 'string' ? ['text'] : [...new Set(entry.modalities ?? ['text'])],
    })
  }
  return [...merged.values()]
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
 * 每个供应商附带其模型目录（`position` 排序），供选择器与运行时共用。
 *
 * @param ownerId 当前用户 ID，来自 JWT `sub`
 */
export async function listProviders(ownerId: string): Promise<PublicProvider[]> {
  const rows = await db
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.ownerId, ownerId))
    .orderBy(desc(aiProviders.isDefault), desc(aiProviders.priority), desc(aiProviders.updatedAt))
  if (rows.length === 0) {
    return []
  }
  const modelRows = await db
    .select({
      providerId: providerModels.providerId,
      id: providerModels.id,
      model: providerModels.model,
      position: providerModels.position,
      contextWindow: providerModels.contextWindow,
      maxOutput: providerModels.maxOutput,
      inputPrice: providerModels.inputPrice,
      outputPrice: providerModels.outputPrice,
      enabled: providerModels.enabled,
      modalities: providerModels.modalities,
    })
    .from(providerModels)
    .where(
      inArray(
        providerModels.providerId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(providerModels.position), asc(providerModels.model))
  const byProvider = new Map<string, ProviderModelItem[]>()
  for (const item of modelRows) {
    const list = byProvider.get(item.providerId) ?? []
    list.push({
      id: item.id,
      model: item.model,
      position: item.position,
      contextWindow: item.contextWindow,
      maxOutput: item.maxOutput,
      inputPrice: item.inputPrice,
      outputPrice: item.outputPrice,
      enabled: item.enabled,
      modalities: item.modalities ?? ['text'],
      // 推理档位由 toPublic 按 vendorId 回填，这里先占位。
      reasoningEfforts: null,
    })
    byProvider.set(item.providerId, list)
  }
  return rows.map((row) => toPublic(row, byProvider.get(row.id) ?? []))
}

/**
 * 解析供应商的可用密钥：存储密钥优先，其次是 `apiKeyEnv` 指向的环境变量。
 * 对应上游“密钥留空用环境认证”；两者都没有时返回 undefined，由调用方兜底。
 *
 * @param row 供应商行
 * @returns 明文密钥或 undefined
 */
export function resolveApiKey(row: ProviderRow): string | undefined {
  return (
    decryptSecret(row.apiKeyCipher) ??
    (row.apiKeyEnv === null ? undefined : process.env[row.apiKeyEnv]) ??
    undefined
  )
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
 * 未显式给目录时，用默认模型种子一条；默认模型一定在目录首位。
 *
 * @param input `apiKey` 只写，写入前会加密
 * @returns 不含密钥明文的供应商
 */

/**
 * 判断数据库错误是否属于可重试的锁冲突（MySQL 死锁/锁等待超时）。
 *
 * @param error 捕获到的错误（可能嵌套 cause）
 * @returns 可重试返回 true
 */
export function isRetryableProviderLockError(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 3 && current !== null && current !== undefined; depth += 1) {
    const record = current as { code?: unknown; errno?: unknown; cause?: unknown }
    if (
      record.code === 'ER_LOCK_DEADLOCK' ||
      record.code === 'ER_LOCK_WAIT_TIMEOUT' ||
      record.errno === 1213 ||
      record.errno === 1205
    ) {
      return true
    }
    current = record.cause
  }
  return false
}

async function withProviderLockRetry<T>(task: () => Promise<T>): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await task()
    } catch (error) {
      if (!isRetryableProviderLockError(error) || attempt >= 2) throw error
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)))
    }
  }
  throw lastError
}

export async function createProvider(ownerId: string, input: CreateInput): Promise<PublicProvider> {
  const id = randomUUID()
  const defaults = providerDefaults(input.kind)
  const defaultModel = input.model ?? defaults.model
  const seeds = input.models ?? (defaultModel === null ? [] : [defaultModel])
  const directory = normalizeModelEntries(seeds)
  if (defaultModel !== null && !directory.some((item) => item.model === defaultModel)) {
    directory.unshift({
      model: defaultModel,
      contextWindow: null,
      maxOutput: null,
      inputPrice: null,
      outputPrice: null,
      enabled: true,
      modalities: ['text'],
    })
  }
  const effectiveModel = defaultModel ?? directory[0]?.model ?? null
  await withProviderLockRetry(() =>
    db.transaction(async (tx) => {
      if (input.isDefault === true) {
        await tx
          .update(aiProviders)
          .set({ isDefault: false })
          .where(and(eq(aiProviders.ownerId, ownerId), eq(aiProviders.isDefault, true)))
      }
      await tx.insert(aiProviders).values({
        id,
        ownerId,
        kind: input.kind,
        label: input.label,
        baseUrl: input.baseUrl ?? defaults.baseUrl,
        apiKeyCipher: cipherInput(input.apiKey) ?? null,
        model: effectiveModel,
        contextWindow: input.contextWindow ?? null,
        maxOutput: input.maxOutput ?? null,
        reasoning: input.reasoning ?? false,
        apiKeyEnv: input.apiKeyEnv ?? null,
        vendorId: input.vendorId === '' ? null : (input.vendorId ?? null),
        compat: input.compat ?? null,
        priority: input.priority ?? 0,
        isDefault: input.isDefault ?? false,
        enabled: input.enabled ?? true,
      })
      await saveModels(tx, id, directory)
    }),
  )
  const row = await ownedProvider(ownerId, id)
  return toPublic(row, await loadModels(id))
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
  const apiKeyEnv =
    input.apiKeyEnv === undefined
      ? undefined
      : input.apiKeyEnv === null || input.apiKeyEnv === ''
        ? null
        : input.apiKeyEnv
  const vendorId =
    input.vendorId === undefined
      ? undefined
      : input.vendorId === null || input.vendorId === ''
        ? null
        : input.vendorId
  // 默认模型改名时先读出现有目录，事务内只写，避免目录与默认模型脱节。
  const existingEntries =
    input.models === undefined && model !== undefined && model !== null ? await loadModels(id) : []
  // 只有 `models` 的 PATCH 没有标量列可写；空 `.set({})` 会让 drizzle 抛错并变成 500。
  const columnPatch = {
    ...(input.kind !== undefined ? { kind: input.kind } : {}),
    ...(input.label !== undefined ? { label: input.label } : {}),
    ...(baseUrl !== undefined ? { baseUrl } : {}),
    ...(apiKeyCipher !== undefined ? { apiKeyCipher } : {}),
    ...(model !== undefined ? { model } : {}),
    ...(input.contextWindow !== undefined ? { contextWindow: input.contextWindow } : {}),
    ...(input.maxOutput !== undefined ? { maxOutput: input.maxOutput } : {}),
    ...(input.reasoning !== undefined ? { reasoning: input.reasoning } : {}),
    ...(apiKeyEnv !== undefined ? { apiKeyEnv } : {}),
    ...(vendorId !== undefined ? { vendorId } : {}),
    ...(input.compat !== undefined ? { compat: input.compat } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
  }
  await db.transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx
        .update(aiProviders)
        .set({ isDefault: false })
        .where(and(eq(aiProviders.ownerId, ownerId), eq(aiProviders.isDefault, true)))
    }
    if (Object.keys(columnPatch).length > 0) {
      await tx
        .update(aiProviders)
        .set(columnPatch)
        .where(and(eq(aiProviders.id, id), eq(aiProviders.ownerId, ownerId)))
    }
    if (input.models !== undefined) {
      const directory = normalizeModelEntries(input.models)
      if (
        model !== undefined &&
        model !== null &&
        !directory.some((item) => item.model === model)
      ) {
        directory.unshift({
          model,
          contextWindow: null,
          maxOutput: null,
          inputPrice: null,
          outputPrice: null,
          enabled: true,
          modalities: ['text'],
        })
      }
      await saveModels(tx, id, directory)
    } else if (model !== undefined && model !== null) {
      if (!existingEntries.some((item) => item.model === model)) {
        await saveModels(tx, id, [
          {
            model,
            contextWindow: null,
            maxOutput: null,
            inputPrice: null,
            outputPrice: null,
            enabled: true,
            modalities: ['text'],
          },
          ...existingEntries.map((item) => ({ ...item, modalities: [...item.modalities] })),
        ])
      }
    }
  })
  const row = await ownedProvider(ownerId, id)
  return toPublic(row, await loadModels(id))
}

/**
 * 删除供应商；记录不存在时同样返回 404，避免泄露他人资源是否存在。
 */
export async function deleteProvider(ownerId: string, id: string): Promise<void> {
  await ownedProvider(ownerId, id)
  await db.delete(aiProviders).where(and(eq(aiProviders.id, id), eq(aiProviders.ownerId, ownerId)))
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
  return { provider: toPublic(row, await loadModels(row.id)), apiKey: resolveApiKey(row) }
}
