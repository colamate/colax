/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

const PROVIDER_KIND_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  deepseek: 'DeepSeek',
  custom: 'OpenAI 兼容',
}

/**
 * 会话模型标签：无供应商时必须明示体验模型，不用“默认模型”误导用户。
 * DSH 标准要求输入区显示真实模型名；Hola 在 stub 下显示“本地体验模型”（v0.6.0 AC-10）。
 *
 * @param kind 供应商类型，为空表示未绑定供应商
 * @param model 模型名，为空表示跟随供应商默认
 * @returns 展示用标签；未知 kind 原样透出，避免吞掉后端新增类型
 */
export function modelLabel(kind: string | null, model: string | null): string {
  if (kind === null && model === null) {
    return '本地体验模型'
  }
  if (kind === null) {
    // 已知模型名但未绑定供应商时直接展示真实模型名。
    return model as string
  }
  const provider = PROVIDER_KIND_LABELS[kind] ?? kind
  if (model === null) {
    return provider
  }
  return `${provider} · ${model}`
}
