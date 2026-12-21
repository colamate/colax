/**
 * @name provider-kind.ts
 * @description 类型选择器的后备常量：服务端 `/kinds` 不可用时使用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProviderItem, ProviderKindMeta } from '../../../widgets/api/interface/providers'

/** 类型选择器的后备常量：服务端 `/kinds` 不可用时使用。 */
export const FALLBACK_KINDS: readonly ProviderKindMeta[] = [
  {
    kind: 'openai',
    label: 'OpenAI',
    wire: 'openai-completions',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    hint: '官方或 OpenAI 兼容中转',
  },
  {
    kind: 'anthropic',
    label: 'Anthropic',
    wire: 'anthropic-messages',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-20241022',
    hint: '走原生 Messages 协议直连官方',
  },
  {
    kind: 'deepseek',
    label: 'DeepSeek',
    wire: 'openai-completions',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    hint: '官方 api.deepseek.com',
  },
  {
    kind: 'custom',
    label: 'OpenAI 兼容',
    wire: 'openai-completions',
    defaultBaseUrl: null,
    defaultModel: null,
    hint: '第三方网关：OpenRouter、硅基流动、Ollama 等',
  },
]

/**
 * 取供应商类型的展示元数据，服务端不可用时回退本地常量。
 *
 * @param kinds 服务端下发的类型元数据，可能为空
 * @param kind 供应商类型
 * @returns 对应元数据，找不到时回退 custom
 */
export function kindMetaOf(
  kinds: readonly ProviderKindMeta[] | null,
  kind: ProviderItem['kind'],
): ProviderKindMeta {
  const list = kinds === null || kinds.length === 0 ? FALLBACK_KINDS : kinds
  return list.find((item) => item.kind === kind) ?? list[list.length - 1]!
}

/**
 * 接线协议的中文短标签，用于卡片徽标。
 *
 * @param wire `openai-completions` / `anthropic-messages` 等
 * @returns 中文标签
 */
export function wireLabel(wire: string): string {
  return wire === 'anthropic-messages' ? 'Anthropic 原生' : 'OpenAI 兼容'
}
