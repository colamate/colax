/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ModelChoice } from '../components/Composer'
import type { ProviderItem } from '../../../widgets/api/interface/providers'

/** 允许写入 patch 的 compat 开关，与服务端 `ProviderCompatSchema` 对齐。 */
export const COMPAT_KEYS = ['maxTokensField', 'supportsDeveloperRole', 'thinkingFormat'] as const

/**
 * 把供应商列表展开为 composer 模型选项：一个供应商一行变为一模型一行。
 * 目录为空时回退单模型的旧行为，避免老数据在选择器里消失。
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
    const models = provider.models.length > 0 ? provider.models.map((item) => item.model) : []
    const names = models.length > 0 ? models : provider.model === null ? [] : [provider.model]
    for (const model of names) {
      choices.push({
        id: `${provider.id}:${model}`,
        label: `${provider.label} · ${model}`,
        kind: provider.kind,
        model,
      })
    }
  }
  return choices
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
