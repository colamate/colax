/**
 * @name model-readiness.ts
 * @description 当前账号是否具备可发送的模型路由。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ProviderItem } from '@widget/api/interface/providers'

/** 当前账号是否具备可发送的模型路由。 */
export type ModelReadinessState = 'ready' | 'unconfigured'

/** 发送门禁与输入区共用的模型可用性。 */
export interface ModelReadiness {
  readonly state: ModelReadinessState
  /** ready 时为「供应商 · 模型」，否则为诚实占位。 */
  readonly label: string
  /** 需配置时的入口文案；ready 时为 null。 */
  readonly actionLabel: string | null
  /** 需配置时给用户的中文原因。 */
  readonly message: string
}

/** 与设置页保持一致的默认供应商排序：默认项 > 优先级 > 最近更新。 */
function isBetter(candidate: ProviderItem, current: ProviderItem): boolean {
  if (candidate.isDefault !== current.isDefault) return candidate.isDefault
  if (candidate.priority !== current.priority) return candidate.priority > current.priority
  return Date.parse(candidate.updatedAt) >= Date.parse(current.updatedAt)
}

/** 供应商是否有可用的密钥来源：已保存密钥，或服务端环境变量后备。 */
function hasCredential(provider: ProviderItem): boolean {
  return provider.hasApiKey || provider.apiKeyEnv !== null
}

/** 供应商实际可路由的模型：首选默认模型，否则模型目录中第一个启用项。 */
function modelOf(provider: ProviderItem): string | null {
  if (provider.model !== null && provider.model.trim() !== '') {
    return provider.model
  }
  const firstEnabled = provider.models.find((model) => model.enabled)
  return firstEnabled?.model ?? null
}

/**
 * 计算账号的模型 readiness。只有「启用的供应商 + 可用密钥来源 + 可路由模型」
 * 三者同时满足才允许发送；否则保持需配置，不在界面上伪造默认模型。
 *
 * @param providers 当前用户的供应商目录
 * @returns readiness 状态、展示标签与配置入口文案
 */
export function resolveModelReadiness(providers: readonly ProviderItem[]): ModelReadiness {
  let best: ProviderItem | null = null
  for (const provider of providers) {
    if (!provider.enabled || !hasCredential(provider)) continue
    if (best === null || isBetter(provider, best)) best = provider
  }

  const model = best === null ? null : modelOf(best)
  if (best === null || model === null) {
    return {
      state: 'unconfigured',
      label: '未配置模型',
      actionLabel: '配置模型',
      message: '尚未配置可用的模型，请先在设置中配置供应商与密钥。',
    }
  }

  return {
    state: 'ready',
    label: `${best.label} · ${model}`,
    actionLabel: null,
    message: '',
  }
}

/**
 * 发送门禁：需配置、空白输入或生成中都不得发起聊天请求。
 *
 * @param readiness 当前模型可用性
 * @param text 输入文本
 * @param streaming 是否正在生成
 * @returns 是否允许发送
 */
export function canSendMessage(
  readiness: ModelReadiness,
  text: string,
  streaming: boolean,
): boolean {
  return readiness.state === 'ready' && !streaming && text.trim() !== ''
}

/**
 * 在真正发送前执行门禁；需配置时返回中文原因而不是发起请求。
 *
 * @param input 门禁参数与真实发送回调
 * @returns 是否已发送及发送结果/拦截原因
 */
export async function sendChatWhenReady<T>(input: {
  readiness: ModelReadiness
  text: string
  streaming: boolean
  send: () => Promise<T>
}): Promise<{ sent: boolean; result?: T; reason?: string }> {
  if (!canSendMessage(input.readiness, input.text, input.streaming)) {
    return {
      sent: false,
      reason:
        input.readiness.state === 'unconfigured'
          ? input.readiness.message
          : '当前无法发送，请检查输入或等待回复完成。',
    }
  }
  return { sent: true, result: await input.send() }
}
