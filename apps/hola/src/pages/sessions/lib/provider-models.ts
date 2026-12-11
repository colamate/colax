/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ModelChoice } from '../components/Composer'
import type { ModelModality, ProviderItem } from '../../../widgets/api/interface/providers'

/** 允许写入 patch 的 compat 开关，与服务端 `ProviderCompatSchema` 对齐。 */
export const COMPAT_KEYS = ['maxTokensField', 'supportsDeveloperRole', 'thinkingFormat'] as const

/** 可配置的模型输入类型；文本是所有模型的基础能力。 */
export const MODALITY_OPTIONS: ReadonlyArray<{ value: ModelModality; label: string }> = [
  { value: 'text', label: '文本' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
  { value: 'audio', label: '音频' },
]

/**
 * 输入类型的中文标签；未知值原样展示，避免静默丢失。
 *
 * @param value 输入类型标识
 * @returns 展示用标签
 */
export function modalityLabel(value: string): string {
  return MODALITY_OPTIONS.find((option) => option.value === value)?.label ?? value
}

/**
 * 上下文窗口的人类可读缩写：131072 → `128K`，1048576 → `1M`。
 *
 * @param value 上下文 token 数；null/非法时返回空字符串
 * @returns 缩写或空字符串
 */
export function formatContextWindow(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return ''
  }
  if (value >= 1048576 && value % 1048576 === 0) {
    return `${String(value / 1048576)}M`
  }
  if (value >= 1024) {
    const rounded = Math.round(value / 1024)
    return `${String(rounded)}K`
  }
  return String(value)
}

/**
 * 模型选项的完整表达：`推理档位 · 上下文`，缺失项自动省略。
 * 推理档位优先用厂商目录回填值，否则用供应商“开启推理”开关兜底。
 *
 * @param choice 模型选项的元数据
 * @returns 元数据文案，无可展示项时返回 null
 */
export function describeModelChoice(choice: {
  contextWindow: number | null
  reasoningEfforts: readonly string[] | null
  reasoning: boolean
}): string | null {
  const parts: string[] = []
  if (choice.reasoningEfforts !== null && choice.reasoningEfforts.length > 0) {
    parts.push(`推理 ${choice.reasoningEfforts.join('/')}`)
  } else if (choice.reasoning) {
    parts.push('推理')
  }
  const context = formatContextWindow(choice.contextWindow)
  if (context !== '') {
    parts.push(`上下文 ${context}`)
  }
  return parts.length === 0 ? null : parts.join(' · ')
}

/**
 * 把供应商列表展开为 composer 模型选项：一个供应商一行变为一模型一行。
 * 目录为空时回退单模型的旧行为，避免老数据在选择器里消失。
 * 每个选项携带完整表达所需的元数据：推理档位、上下文与输出上限
 *（单模型覆盖优先，其次供应商级）。
 *
 * @param providers 已启用的供应商列表（调用方负责过滤）
 * @returns 扁平的模型选项
 */
export function expandModelChoices(providers: readonly ProviderItem[]): ModelChoice[] {
  const choices: ModelChoice[] = []
  for (const provider of providers) {
    if (!provider.enabled) {
      continue
    }
    const entries =
      provider.models.length > 0
        ? provider.models
            .filter((item) => item.enabled)
            .map((item) => ({
              name: item.model,
              contextWindow: item.contextWindow ?? provider.contextWindow,
              maxOutput: item.maxOutput ?? provider.maxOutput,
              inputPrice: item.inputPrice,
              outputPrice: item.outputPrice,
              efforts: item.reasoningEfforts,
              modalities: item.modalities,
            }))
        : provider.model === null
          ? []
          : [
              {
                name: provider.model,
                contextWindow: provider.contextWindow,
                maxOutput: provider.maxOutput,
                inputPrice: null,
                outputPrice: null,
                efforts: null as readonly string[] | null,
                modalities: ['text'] as const,
              },
            ]
    for (const entry of entries) {
      choices.push({
        id: `${provider.id}:${entry.name}`,
        label: `${provider.label} · ${entry.name}`,
        kind: provider.kind,
        model: entry.name,
        contextWindow: entry.contextWindow,
        maxOutput: entry.maxOutput,
        inputPrice: entry.inputPrice,
        outputPrice: entry.outputPrice,
        reasoningEfforts: entry.efforts,
        reasoning: provider.reasoning,
        modalities: entry.modalities,
      })
    }
  }
  return choices
}

/**
 * 收集探测结果中尚未收录的模型 id，保持探测返回顺序。
 *
 * @param existing 已有目录（至少含 `model`）
 * @param detected 探测返回的模型 id 列表
 * @returns 需要新增的模型 id
 */
export function collectNewModelIds(
  existing: readonly { model: string }[],
  detected: readonly string[],
): string[] {
  const known = new Set(existing.map((item) => item.model))
  return detected.filter((id) => !known.has(id))
}

/**
 * 连通性检测成功的文案：统一“发现 N 个模型，新增 M 个”的表达。
 *
 * @param discovered 探测返回的模型数
 * @param added 本次新增到目录的模型数
 * @returns 展示文案
 */
export function describeDetectResult(discovered: number, added: number): string {
  const suffix = added > 0 ? `，新增 ${String(added)} 个` : '，目录已是最新'
  return `检测成功：发现 ${String(discovered)} 个模型${suffix}`
}

/**
 * 解析 compat 文本框：空视为未配置；必须为对象且只含允许的开关。
 *
 * @param text 文本框原始输入
 * @returns 合法时返回对象（空输入返回 null），非法时返回错误文案
 */
export function parseCompatJson(
  text: string,
): { compat: Record<string, unknown> | null; error?: string } {
  const trimmed = text.trim()
  if (trimmed === '') {
    return { compat: null }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed) as unknown
  } catch {
    return { compat: null, error: 'compat 不是合法 JSON' }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { compat: null, error: 'compat 必须是 JSON 对象' }
  }
  for (const key of Object.keys(parsed)) {
    if (!(COMPAT_KEYS as readonly string[]).includes(key)) {
      return { compat: null, error: `不支持的开关：${key}，仅支持 ${COMPAT_KEYS.join('、')}` }
    }
  }
  const record = parsed as Record<string, unknown>
  if (
    record.maxTokensField !== undefined &&
    record.maxTokensField !== 'max_tokens' &&
    record.maxTokensField !== 'max_completion_tokens'
  ) {
    return { compat: null, error: 'maxTokensField 只能是 max_tokens 或 max_completion_tokens' }
  }
  if (record.supportsDeveloperRole !== undefined && typeof record.supportsDeveloperRole !== 'boolean') {
    return { compat: null, error: 'supportsDeveloperRole 只能是 true 或 false' }
  }
  if (
    record.thinkingFormat !== undefined &&
    (typeof record.thinkingFormat !== 'string' || record.thinkingFormat.trim() === '')
  ) {
    return { compat: null, error: 'thinkingFormat 必须是非空字符串' }
  }
  return { compat: record }
}

/**
 * 把模型目录文本框按行切分：去空、去重、保序。
 *
 * @param text 每行一个模型 id 的原始输入
 * @returns 干净的模型 id 列表
 */
export function normalizeModelList(text: string): string[] {
  const seen = new Set<string>()
  for (const line of text.split('\n')) {
    const model = line.trim()
    if (model !== '' && !seen.has(model)) {
      seen.add(model)
    }
  }
  return [...seen]
}

/**
 * 解析可选的整数输入：空视为未配置，非数字返回 null。
 *
 * @param value 文本框原始输入
 * @returns 正整数或 null
 */
export function parseOptionalInt(value: string): number | null {
  if (value.trim() === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

/**
 * 格式化模型单价（USD / 百万 tokens）。
 *
 * @param value 单价；null/undefined 表示目录未收录
 * @returns `未设置`、`免费` 或带 `$` 的金额文本
 */
export function formatModelPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '未设置'
  }
  if (value === 0) {
    return '免费'
  }
  const text =
    value >= 1 ? value.toFixed(2) : value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
  return `$${text}`
}

/**
 * 解析可选价格输入：空视为未设置；必须是非负有限数。
 *
 * @param value 文本框原始输入
 * @returns 价格或 null
 */
export function parseOptionalPrice(value: string): number | null {
  if (value.trim() === '') {
    return null
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}
