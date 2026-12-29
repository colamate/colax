/**
 * @name model-menu.ts
 * @description 推理等级选项；空值表示跟随模型默认。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ModelChoice } from '@pages/sessions/components/Composer'
import type { SessionDraft } from '@widget/api/interface/sessions'
import type { ModelSelection } from '@pages/sessions/interface/types'
import { formatContextWindow } from '@pages/sessions/lib/provider-models'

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

/** 是否存在显式模型覆盖（新会话选择器据此决定显示具体模型还是默认模型）。 */
export function hasModelSelection(selection: ModelSelection): boolean {
  return (
    selection.providerKind !== null ||
    selection.model !== null ||
    selection.reasoningEffort !== null ||
    selection.contextWindow !== null ||
    selection.maxOutput !== null
  )
}

/**
 * 将新会话草稿里的模型选择转换为创建会话请求字段；null 字段省略，让服务端跟随默认。
 *
 * @param selection 新会话草稿的模型选择
 * @returns 可展开进 `POST /sessions` 的模型字段
 */
export function newSessionModelDraft(
  selection: ModelSelection,
): Pick<SessionDraft, 'providerKind' | 'model' | 'reasoningEffort' | 'contextWindow' | 'maxOutput'> {
  return {
    ...(selection.providerKind === null ? {} : { providerKind: selection.providerKind }),
    ...(selection.model === null ? {} : { model: selection.model }),
    ...(selection.reasoningEffort === null ? {} : { reasoningEffort: selection.reasoningEffort }),
    ...(selection.contextWindow === null ? {} : { contextWindow: selection.contextWindow }),
    ...(selection.maxOutput === null ? {} : { maxOutput: selection.maxOutput }),
  }
}
