/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ModelChoice } from '../components/Composer'
import { formatContextWindow } from './provider-models'

/** 推理等级选项；空值表示跟随模型默认。 */
export const REASONING_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: '模型默认' },
  { value: 'off', label: '关闭' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'max', label: '最高' },
]

/** 上下文窗口候选值；会话选择只允许从这里挑，避免手输非法数字。 */
export const CONTEXT_PRESETS: readonly number[] = [
  8192, 16_384, 32_768, 65_536, 131_072, 262_144, 524_288, 1_048_576,
]

/** 最大输出候选值。 */
export const OUTPUT_PRESETS: readonly number[] = [1024, 2048, 4096, 8192, 16_384, 32_768, 65_536]

export interface MenuOption {
  value: string
  label: string
}

/**
 * 模型价格的展示文案：未知显式显示“未知”，0 视为免费。
 *
 * @param value 单价（USD / 百万 tokens）
 * @returns 展示文案
 */
export function formatPriceLabel(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '未知'
  }
  if (value === 0) {
    return '免费'
  }
  const text = value >= 1 ? value.toFixed(2) : value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
  return `$${text}`
}

/**
 * 按关键字过滤模型：同时匹配模型名与供应商名称，忽略大小写。
 *
 * @param choices 全部模型选项
 * @param query 用户输入
 * @returns 命中的选项；空关键字返回全部
 */
export function filterModelChoices(
  choices: readonly ModelChoice[],
  query: string,
): ModelChoice[] {
  const keyword = query.trim().toLowerCase()
  if (keyword === '') {
    return [...choices]
  }
  return choices.filter(
    (choice) =>
      choice.model.toLowerCase().includes(keyword) ||
      choice.label.toLowerCase().includes(keyword),
  )
}

/**
 * 生成 token 候选：受模型上限约束，保留会话当前值，升序并去重。
 *
 * @param presets 基础候选
 * @param cap 模型上限；null 表示未知，不截断
 * @param current 会话当前值；null 表示跟随模型
 * @returns 选择器选项，首项为“跟随模型”
 */
function tokenOptions(
  presets: readonly number[],
  cap: number | null,
  current: number | null,
): MenuOption[] {
  const values = new Set<number>(presets.filter((value) => cap === null || value <= cap))
  if (cap !== null && cap > 0) {
    values.add(cap)
  }
  if (current !== null && current > 0) {
    values.add(current)
  }
  return [
    { value: '', label: '跟随模型' },
    ...[...values]
      .sort((left, right) => left - right)
      .map((value) => ({ value: String(value), label: formatContextWindow(value) })),
  ]
}

/**
 * 上下文大小选项。
 *
 * @param choice 当前模型；null 表示跟随默认
 * @param current 会话当前覆盖值
 * @returns 选择器选项
 */
export function contextOptions(
  choice: ModelChoice | null,
  current: number | null,
): MenuOption[] {
  return tokenOptions(CONTEXT_PRESETS, choice?.contextWindow ?? null, current)
}

/**
 * 最大输出选项。
 *
 * @param choice 当前模型；null 表示跟随默认
 * @param current 会话当前覆盖值
 * @returns 选择器选项
 */
export function outputOptions(choice: ModelChoice | null, current: number | null): MenuOption[] {
  return tokenOptions(OUTPUT_PRESETS, choice?.maxOutput ?? null, current)
}

/**
 * 推理等级选项：模型声明了支持档位时只保留可用项。
 *
 * @param choice 当前模型；null 表示跟随默认
 * @returns 选择器选项
 */
export function reasoningOptions(choice: ModelChoice | null): MenuOption[] {
  const supported = choice?.reasoningEfforts
  if (supported === null || supported === undefined || supported.length === 0) {
    return [...REASONING_OPTIONS]
  }
  const allowed = new Set(['off', ...supported])
  return REASONING_OPTIONS.filter(
    (option) => option.value === '' || allowed.has(option.value),
  )
}
