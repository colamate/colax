/**
 * @name model-label.ts
 * @description 没有可用供应商时的诚实占位，不再伪造本地模型。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProviderItem } from '@widget/api/interface/providers'

const PROVIDER_KIND_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  deepseek: 'DeepSeek',
  custom: 'OpenAI 兼容',
}

/** 没有可用供应商时的诚实占位，不再伪造本地模型。 */
export const UNCONFIGURED_MODEL_LABEL = '未配置模型'

/**
 * 会话模型标签：显示供应商与真实模型名。
 *
 * @param kind 供应商类型，为空表示跟随默认
 * @param model 模型名，为空表示跟随该供应商默认
 * @returns 展示用标签；无供应商且无模型时返回「未配置模型」，未知 kind 原样透出
 */
export function modelLabel(kind: string | null, model: string | null): string {
  if (kind === null && model === null) {
    return UNCONFIGURED_MODEL_LABEL
  }
  if (kind === null) {
    return model as string
  }
  const provider = PROVIDER_KIND_LABELS[kind] ?? kind
  if (model === null) {
    return provider
  }
  return `${provider} · ${model}`
}

function isBetter(candidate: ProviderItem, current: ProviderItem): boolean {
  if (candidate.isDefault !== current.isDefault) return candidate.isDefault
  if (candidate.priority !== current.priority) return candidate.priority > current.priority
  return Date.parse(candidate.updatedAt) >= Date.parse(current.updatedAt)
}

/**
 * 选择与服务端一致的默认供应商：显式默认项优先，其次优先级最高，再按更新时间。
 *
 * @param providers 当前用户的供应商列表
 * @returns 可用的默认供应商；全部禁用或为空时返回 null
 */
export function pickDefaultProvider(providers: readonly ProviderItem[]): ProviderItem | null {
  let best: ProviderItem | null = null
  for (const provider of providers) {
    if (!provider.enabled) continue
    if (best === null || isBetter(provider, best)) best = provider
  }
  return best
}

/**
 * 解析会话实际生效的模型标签。
 *
 * 会话未绑定供应商/模型时，服务端会使用默认供应商；界面按同一规则展示真实模型，
 * 避免新会话停留在占位标签。
 *
 * @param providers 当前用户的供应商列表
 * @param kind 会话绑定的供应商类型；null 表示跟随默认
 * @param model 会话绑定的模型；null 表示跟随供应商默认
 * @returns 实际生效的展示标签
 */
export function resolveModelLabel(
  providers: readonly ProviderItem[],
  kind: string | null,
  model: string | null,
): string {
  if (kind !== null) {
    const provider = pickDefaultProvider(providers.filter((item) => item.kind === kind))
    const label = provider?.label ?? modelLabel(kind, null)
    const effective = model ?? provider?.model ?? null
    return effective === null ? label : `${label} · ${effective}`
  }
  if (model !== null) {
    // 已知模型时优先使用其所属供应商的用户命名，找不到再单独展示模型名。
    const owner = providers.find(
      (item) =>
        item.enabled &&
        (item.model === model || item.models.some((entry) => entry.model === model)),
    )
    return owner === undefined ? model : `${owner.label} · ${model}`
  }
  const provider = pickDefaultProvider(providers)
  return provider === null
    ? UNCONFIGURED_MODEL_LABEL
    : `${provider.label} · ${provider.model ?? UNCONFIGURED_MODEL_LABEL}`
}
